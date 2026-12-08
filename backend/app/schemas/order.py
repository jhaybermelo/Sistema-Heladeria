from pydantic import BaseModel, Field
from decimal import Decimal
from datetime import datetime
from typing import Optional


class PublicOrderItem(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=20)


class PublicOrderCreate(BaseModel):
    table_number: int = Field(ge=1, le=999)
    items: list[PublicOrderItem] = Field(min_length=1, max_length=40)
    notes: Optional[str] = Field(default=None, max_length=300)


class PublicOrderCreated(BaseModel):
    id: int
    table_number: int
    total: Decimal


class PublicProduct(BaseModel):
    id: int
    name: str
    description: Optional[str]
    price: Decimal
    category_id: Optional[int]
    category_name: Optional[str]
    image_url: Optional[str]
    image_urls: list[str] = []
    size: Optional[str] = None
    includes: list[str] = []
    available: bool


class PublicMenu(BaseModel):
    business_name: str
    currency_symbol: str
    logo_url: Optional[str]
    products: list[PublicProduct]


class OrderItemResponse(BaseModel):
    id: int
    product_id: int
    product_name: str
    unit_price: Decimal
    quantity: int

    model_config = {"from_attributes": True}


class OrderCustomerResponse(BaseModel):
    id: int
    full_name: str
    document_id: Optional[str]
    phone: Optional[str]
    address: Optional[str]

    model_config = {"from_attributes": True}


class OrderResponse(BaseModel):
    id: int
    table_number: int
    notes: Optional[str]
    status: str
    total: Decimal
    extra_amount: Decimal = Decimal("0")
    extra_note: Optional[str] = None
    sale_id: Optional[int]
    customer: Optional[OrderCustomerResponse] = None
    created_at: datetime
    items: list[OrderItemResponse] = []

    model_config = {"from_attributes": True}


class OrderEditItem(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=99)


class OrderEdit(BaseModel):
    items: list[OrderEditItem] = Field(min_length=1, max_length=40)
    extra_amount: Decimal = Field(default=Decimal("0"), ge=0, le=10_000_000)
    extra_note: Optional[str] = Field(default=None, max_length=100)


class OrderCustomerSet(BaseModel):
    customer_id: Optional[int] = None   # None = quitar el cliente


class OrderPay(BaseModel):
    payment_method: str = "cash"
    customer_id: Optional[int] = None
    paid_amount: Optional[Decimal] = None   # None = pago completo
