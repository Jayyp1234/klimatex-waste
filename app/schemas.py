from pydantic import BaseModel, Field

WASTE_CLASSES = ["organic_food", "organic_garden", "plastic", "paper", "metal", "glass", "ewaste", "residual"]


class ItemIn(BaseModel):
    waste_class: str
    kg: float = Field(gt=0)
    route: str = "recycle"            # recycle | compost | biogas | certified
    photo_url: str | None = None
    photo_hash: str | None = None
    ai_class_probs: dict | None = None
    contamination_flag: bool = False
    missorted_kg: float = 0.0
    confirmed_class: str | None = None


class PickupIn(BaseModel):
    household_id: str
    collector_id: str
    bag_qr: str
    lat: float | None = None
    lon: float | None = None
    items: list[ItemIn]
    binned: dict[str, float] = {}     # what the household still put in the bin this period (for the grade baseline)


class SaleIn(BaseModel):
    collector_id: str
    aggregator_id: str
    waste_class: str
    kg: float = Field(gt=0)
    price_kobo: int = Field(ge=0)


class LoanOfferIn(BaseModel):
    borrower_id: str
    asset: str
    principal_kobo: int = Field(gt=0)
    repayment_share: float = Field(gt=0, le=0.5)
