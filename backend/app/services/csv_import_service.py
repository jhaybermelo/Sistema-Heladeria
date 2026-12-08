import io
import re
from decimal import Decimal, InvalidOperation
from typing import Any

import pandas as pd


REQUIRED_COLUMNS = {"name", "sku", "price"}


def _decode(content: bytes) -> str:
    try:
        return content.decode("utf-8-sig")
    except UnicodeDecodeError:
        return content.decode("cp1252", errors="replace")  # CSV guardado desde Excel


def _money(value: str) -> str:
    # "4.500" se leería como 4,5: se rechaza en vez de guardar un precio equivocado.
    if re.fullmatch(r"\d{1,3}(\.\d{3})+", value):
        raise ValueError
    number = Decimal(value)
    if not number.is_finite() or number < 0:
        raise ValueError
    return str(number)


def parse_csv(content: bytes) -> dict[str, Any]:
    try:
        text = _decode(content)
        header = text.split("\n", 1)[0]
        # Excel en español separa con ";" en lugar de ","
        sep = ";" if header.count(";") > header.count(",") else ","
        df = pd.read_csv(io.StringIO(text), sep=sep, dtype=str, keep_default_na=False).fillna("")
    except Exception as e:
        return {"valid_rows": [], "error_rows": [{"row": 0, "errors": [f"No se pudo leer el archivo CSV: {e}"]}], "total": 0}

    df.columns = [c.strip().lower() for c in df.columns]
    missing = REQUIRED_COLUMNS - set(df.columns)
    if missing:
        return {
            "valid_rows": [],
            "error_rows": [{"row": 0, "errors": [f"Columnas requeridas faltantes: {', '.join(sorted(missing))}"]}],
            "total": 0,
        }

    valid_rows = []
    error_rows = []

    for idx, raw in df.iterrows():
        row_num = idx + 2  # 1-indexed + header row
        row = {k: str(v).strip() for k, v in raw.to_dict().items()}
        errors = []
        cleaned: dict[str, Any] = {"row": row_num}

        for col in ("name", "sku"):
            if row.get(col):
                cleaned[col] = row[col]
            else:
                errors.append(f"'{col}' es requerido")

        for col in ("price", "cost"):
            value = row.get(col, "")
            if not value and col == "cost":
                continue
            try:
                cleaned[col] = _money(value)
            except (InvalidOperation, ValueError):
                errors.append(f"'{col}' debe ser un número sin puntos de miles ni $: {value}")

        for col in ("quantity", "low_stock_threshold", "category_id"):
            if row.get(col):
                try:
                    cleaned[col] = int(row[col])
                except ValueError:
                    errors.append(f"'{col}' debe ser entero: {row[col]}")

        for col in ("barcode", "description", "category"):
            if row.get(col):
                cleaned[col] = row[col]

        # Información del detalle del producto (se guarda en attributes)
        attributes: dict[str, Any] = {}
        if row.get("size"):
            attributes["tamano"] = row["size"]
        includes = [item.strip() for item in row.get("includes", "").split("|") if item.strip()]
        if includes:
            attributes["contenido"] = includes
        if attributes:
            cleaned["attributes"] = attributes

        if errors:
            error_rows.append({"row": row_num, "data": row, "errors": errors})
        else:
            valid_rows.append(cleaned)

    return {"valid_rows": valid_rows, "error_rows": error_rows, "total": len(df)}
