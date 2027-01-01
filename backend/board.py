from collections import Counter
from typing import Annotated, Self

from pydantic import BaseModel, Field, StringConstraints, model_validator

COLUMN_IDS = ["col-backlog", "col-discovery", "col-progress", "col-review", "col-done"]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class Card(BaseModel, extra="forbid"):
    id: str
    title: Title
    details: str


class Column(BaseModel, extra="forbid"):
    id: str
    title: Title
    cardIds: list[str]


class BoardData(BaseModel, extra="forbid"):
    columns: list[Column]
    cards: dict[str, Card]

    @model_validator(mode="after")
    def validate_board(self) -> Self:
        if [column.id for column in self.columns] != COLUMN_IDS:
            raise ValueError("Column IDs and order are fixed")

        for key, card in self.cards.items():
            if not key.strip() or key in COLUMN_IDS or key != card.id:
                raise ValueError("Each card needs a matching ID distinct from column IDs")

        placements = Counter(card_id for column in self.columns for card_id in column.cardIds)
        if placements != Counter(self.cards.keys()):
            raise ValueError("Each card must appear exactly once on the board")
        return self


class BoardSnapshot(BaseModel, extra="forbid"):
    board: BoardData
    revision: int = Field(strict=True, ge=1, le=2**63 - 1)
