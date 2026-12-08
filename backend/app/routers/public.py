"""Endpoints SIN autenticación para la página de pedidos de los clientes (QR de mesa)."""
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from app.database import get_db
from app.models.product import Product
from app.models.business_config import BusinessConfig
from app.models.order import Order, OrderItem
from app.core.rate_limit import LoginRateLimiter
from app.core.logging_config import get_logger
from app.schemas.order import PublicMenu, PublicProduct, PublicOrderCreate, PublicOrderCreated
from app.config import settings

router = APIRouter(prefix="/public", tags=["public"])
logger = get_logger("orders", settings.LOG_DIR)

# Máx. 30 pedidos por IP cada 10 min (el wifi del local comparte IP entre clientes).
order_limiter = LoginRateLimiter(max_attempts=30, window_seconds=600)
MAX_PENDING_PER_TABLE = 10


def _size(attributes: dict | None) -> str | None:
    value = (attributes or {}).get("tamano")
    return value if isinstance(value, str) and value.strip() else None


def _includes(attributes: dict | None) -> list[str]:
    value = (attributes or {}).get("contenido")
    return [v for v in value if isinstance(v, str) and v.strip()] if isinstance(value, list) else []


@router.get("/menu", response_model=PublicMenu)
async def get_menu(db: AsyncSession = Depends(get_db)):
    config = (await db.execute(select(BusinessConfig).limit(1))).scalar_one_or_none()
    result = await db.execute(
        select(Product)
        .options(selectinload(Product.category))
        .where(Product.is_active == True)
        .order_by(Product.name)
    )
    products = [
        PublicProduct(
            id=p.id,
            name=p.name,
            description=p.description,
            price=p.price,
            category_id=p.category_id,
            category_name=p.category.name if p.category else None,
            image_url=p.image_url,
            image_urls=[i.url for i in p.images],
            size=_size(p.attributes),
            includes=_includes(p.attributes),
            available=p.quantity > 0,
        )
        for p in result.scalars().all()
    ]
    logo = "/" + config.logo_path.replace("\\", "/") if config and config.logo_path else None
    return PublicMenu(
        business_name=config.business_name if config else "Menú",
        currency_symbol=config.currency_symbol if config else "$",
        logo_url=logo,
        products=products,
    )


@router.post("/orders", response_model=PublicOrderCreated, status_code=201)
async def create_order(data: PublicOrderCreate, request: Request, db: AsyncSession = Depends(get_db)):
    ip = request.client.host if request.client else "unknown"
    order_limiter.check(ip)
    order_limiter.register_failure(ip)  # cuenta cada pedido en la ventana

    pending = (await db.execute(
        select(Order.id).where(Order.table_number == data.table_number, Order.status == "pending")
    )).scalars().all()
    if len(pending) >= MAX_PENDING_PER_TABLE:
        raise HTTPException(status_code=429, detail="Esta mesa tiene demasiados pedidos pendientes. Avisa al personal.")

    # Unir líneas repetidas del mismo producto
    qty: dict[int, int] = {}
    for it in data.items:
        qty[it.product_id] = qty.get(it.product_id, 0) + it.quantity

    products = (await db.execute(
        select(Product).where(Product.id.in_(qty.keys()), Product.is_active == True)
    )).scalars().all()
    by_id = {p.id: p for p in products}

    total = Decimal("0")
    items: list[OrderItem] = []
    for pid, q in qty.items():
        p = by_id.get(pid)
        if not p:
            raise HTTPException(status_code=404, detail="Un producto del pedido ya no está disponible")
        if p.quantity < q:
            raise HTTPException(status_code=400, detail=f"'{p.name}' no tiene disponibilidad suficiente")
        total += p.price * q
        items.append(OrderItem(product_id=p.id, product_name=p.name, unit_price=p.price, quantity=q))

    order = Order(table_number=data.table_number, notes=(data.notes or "").strip() or None, total=total, items=items)
    db.add(order)
    await db.commit()
    await db.refresh(order)
    logger.info("[ORDER_CREATED] order=%s mesa=%s items=%s total=%s ip=%s", order.id, order.table_number, len(items), total, ip)
    return PublicOrderCreated(id=order.id, table_number=order.table_number, total=order.total)
