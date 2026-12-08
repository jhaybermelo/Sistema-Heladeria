from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.database import get_db
from app.models.user import User
from app.models.order import Order, OrderItem
from app.models.product import Product
from app.models.customer import Customer
from app.core.dependencies import get_current_user
from app.core.logging_config import get_logger
from app.schemas.order import OrderResponse, OrderPay, OrderEdit, OrderCustomerSet
from app.schemas.sale import SaleCreate, SaleItemCreate
from app.services.sale_service import SaleService
from app.config import settings

router = APIRouter(prefix="/orders", tags=["orders"])
logger = get_logger("orders", settings.LOG_DIR)


@router.get("", response_model=list[OrderResponse])
async def list_orders(
    status_filter: str = Query(default="pending", alias="status"),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = select(Order).where(Order.status == status_filter)
    # Pendientes: el más antiguo primero. Resto: los más recientes primero (máx. 100)
    q = q.order_by(Order.created_at.asc()) if status_filter == "pending" else q.order_by(Order.created_at.desc()).limit(100)
    return (await db.execute(q)).scalars().all()


@router.get("/pending-count")
async def pending_count(db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    n = (await db.execute(select(func.count()).select_from(Order).where(Order.status == "pending"))).scalar_one()
    return {"count": n}


async def _get_pending(db: AsyncSession, order_id: int) -> Order:
    order = (await db.execute(select(Order).where(Order.id == order_id).with_for_update())).scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    if order.status != "pending":
        raise HTTPException(status_code=400, detail="El pedido ya fue cobrado o cancelado")
    return order


@router.put("/{order_id}", response_model=OrderResponse)
async def edit_order(
    order_id: int,
    data: OrderEdit,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Modifica un pedido pendiente: productos, cantidades y valor adicional."""
    order = await _get_pending(db, order_id)
    quantities: dict[int, int] = {}
    for item in data.items:
        quantities[item.product_id] = quantities.get(item.product_id, 0) + item.quantity

    products = (await db.execute(select(Product).where(Product.id.in_(quantities)))).scalars().all()
    by_id = {p.id: p for p in products}
    for product_id, quantity in quantities.items():
        product = by_id.get(product_id)
        if not product or not product.is_active:
            raise HTTPException(status_code=400, detail="Hay un producto que ya no está disponible; quítalo del pedido")
        if product.quantity < quantity:
            raise HTTPException(status_code=400, detail=f"Stock insuficiente para '{product.name}'. Disponible: {product.quantity}")

    # Lo que ya estaba conserva el precio con el que se pidió; lo nuevo toma el actual.
    current: dict[int, OrderItem] = {}
    for item in list(order.items):
        if item.product_id in quantities and item.product_id not in current:
            current[item.product_id] = item
        else:
            order.items.remove(item)
    for product_id, quantity in quantities.items():
        if product_id in current:
            current[product_id].quantity = quantity
        else:
            product = by_id[product_id]
            order.items.append(OrderItem(
                product_id=product.id, product_name=product.name,
                unit_price=product.price, quantity=quantity,
            ))

    order.extra_amount = data.extra_amount
    order.extra_note = (data.extra_note or "").strip() or None if data.extra_amount > 0 else None
    order.total = sum((i.unit_price * i.quantity for i in order.items), data.extra_amount)
    await db.commit()
    logger.info("[ORDER_EDITED] order=%s total=%s extra=%s by=user#%s", order_id, order.total, order.extra_amount, current_user.id)
    return (await db.execute(
        select(Order).where(Order.id == order_id).execution_options(populate_existing=True)
    )).scalar_one()


@router.put("/{order_id}/customer", response_model=OrderResponse)
async def set_order_customer(
    order_id: int,
    data: OrderCustomerSet,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Asocia (o quita) el cliente de un pedido pendiente."""
    order = await _get_pending(db, order_id)
    if data.customer_id is not None and not await db.get(Customer, data.customer_id):
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    order.customer_id = data.customer_id
    await db.commit()
    logger.info("[ORDER_CUSTOMER] order=%s customer=%s by=user#%s", order_id, data.customer_id, current_user.id)
    return (await db.execute(
        select(Order).where(Order.id == order_id).execution_options(populate_existing=True)
    )).scalar_one()


@router.post("/{order_id}/pay", response_model=OrderResponse)
async def pay_order(
    order_id: int,
    data: OrderPay,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Cobra el pedido: crea la venta (descuenta stock) y lo marca como pagado."""
    order = await _get_pending(db, order_id)
    sale = await SaleService(db).create_sale(
        SaleCreate(
            items=[SaleItemCreate(product_id=i.product_id, quantity=i.quantity) for i in order.items],
            payment_method=data.payment_method,
            notes=f"Mesa {order.table_number} (pedido #{order.id})",
            customer_id=data.customer_id or order.customer_id,
            paid_amount=data.paid_amount,
        ),
        current_user.id,
        unit_prices={i.product_id: i.unit_price for i in order.items},
        extra_amount=order.extra_amount,
        extra_note=order.extra_note,
    )
    order = await _get_pending(db, order_id)
    order.status = "paid"
    order.sale_id = sale.id
    await db.commit()
    await db.refresh(order)
    logger.info("[ORDER_PAID] order=%s sale=%s by=user#%s", order.id, sale.id, current_user.id)
    return order


@router.post("/{order_id}/cancel", response_model=OrderResponse)
async def cancel_order(order_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    order = await _get_pending(db, order_id)
    order.status = "cancelled"
    await db.commit()
    await db.refresh(order)
    logger.info("[ORDER_CANCELLED] order=%s by=user#%s", order.id, current_user.id)
    return order
