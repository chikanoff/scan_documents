from __future__ import annotations

from pydantic import BaseModel, Field


class ReceiptItem(BaseModel):
    name: str
    quantity: float | None = None
    unit: str | None = None
    unit_price: float | None = None
    amount: float | None = None
    vat_per_unit: float | None = None
    vat_rate: float | None = Field(None, description="Ставка НДС, например 20")


class CashReceipt(BaseModel):
    organization: str | None = None
    address: str | None = None
    unp: str | None = Field(None, description="УНП")
    rn_skko: str | None = Field(None, description="РН СККО")
    payment_document_number: str | None = None
    items: list[ReceiptItem] = Field(default_factory=list)
    total_vat: float | None = None
    total_amount: float | None = Field(None, description="Итого к оплате")
    payment_method: str | None = None
    cash_tendered: float | None = None
    change: float | None = None
    cashier: str | None = None
    datetime: str | None = None
    uid: str | None = Field(None, description="УИ 24 hex")
    cash_document_number: str | None = None
    card_mask: str | None = None
    rrn: str | None = None
    bonuses: float | None = None
    currency: str | None = "BYN"
