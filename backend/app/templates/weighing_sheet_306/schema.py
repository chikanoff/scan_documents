from __future__ import annotations

from pydantic import BaseModel, Field


class WeighingRow(BaseModel):
    inventory_number: str = Field(..., description="Инвентарный номер животного")
    heads: float | None = Field(None, description="Количество голов")
    weight_previous_kg: float | None = Field(None, description="Живая масса на предыдущую дату, кг")
    weight_current_kg: float | None = Field(None, description="Живая масса на дату взвешивания, кг")
    gain_kg: float | None = Field(None, description="Прирост живой массы, кг")


class WeighingSheet306(BaseModel):
    organization: str | None = None
    department: str | None = None
    statement_number: str | None = None
    statement_date: str | None = Field(None, description="Дата ведомости ДД.ММ.ГГГГ")
    animal_group: str | None = Field(None, description="Вид, группа животных")
    assigned_to: str | None = Field(None, description="За кем закреплены животные")
    previous_weighing_date: str | None = None
    rows: list[WeighingRow] = Field(default_factory=list)
    total_heads: float | None = None
    total_weight_previous_kg: float | None = None
    total_weight_current_kg: float | None = None
    total_gain_kg: float | None = None
    total_gain_reported: float | None = Field(
        None, description="Всего прироста живой массы (если отдельно от итога таблицы)"
    )
    average_gain_per_head: float | None = None
    zootechnician: str | None = None
    farm_manager: str | None = None
    responsible_person: str | None = None
    accountant: str | None = None
