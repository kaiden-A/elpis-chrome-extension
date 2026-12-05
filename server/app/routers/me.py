from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from ..auth import Principal, require_principal
from ..schemas import MeResponse

router = APIRouter(tags=["me"])


@router.get("/v1/me", response_model=MeResponse)
def me(principal: Annotated[Principal, Depends(require_principal)]) -> MeResponse:
    return MeResponse(
        id=principal.id,
        kind=principal.kind,
        email=principal.email,
        name=principal.name,
    )
