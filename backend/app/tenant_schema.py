"""Safe schema migration allowing tenants to exist independently of properties/contracts."""

import re

from sqlalchemy import inspect, text


NULLABLE_TENANT_COLUMNS = (
    "property_id",
    "contract_start_date",
    "contract_end_date",
)


def migrate_tenant_standalone_schema(engine) -> bool:
    """
    Make legacy tenant property and contract-date fields nullable.

    Returns True when a migration was performed, False when already migrated.
    Supports SQLite and PostgreSQL.
    """
    dialect = engine.dialect.name

    if dialect == "sqlite":
        return _migrate_sqlite(engine)

    if dialect == "postgresql":
        return _migrate_postgresql(engine)

    raise RuntimeError(f"Unsupported database dialect: {dialect}")


def _migrate_postgresql(engine) -> bool:
    columns = {
        column["name"]: column
        for column in inspect(engine).get_columns("tenants")
    }

    missing = set(NULLABLE_TENANT_COLUMNS) - set(columns)
    if missing:
        raise RuntimeError(
            f"Missing expected tenants columns: {sorted(missing)}"
        )

    required_changes = [
        name for name in NULLABLE_TENANT_COLUMNS
        if not columns[name]["nullable"]
    ]

    if not required_changes:
        return False

    with engine.begin() as connection:
        for name in required_changes:
            connection.execute(
                text(f'ALTER TABLE tenants ALTER COLUMN "{name}" DROP NOT NULL')
            )

    return True


def _migrate_sqlite(engine) -> bool:
    raw = engine.raw_connection()
    cursor = raw.cursor()

    try:
        raw.commit()

        cursor.execute("PRAGMA foreign_keys=OFF")
        if cursor.execute("PRAGMA foreign_keys").fetchone()[0] != 0:
            raise RuntimeError("Could not disable SQLite foreign keys safely")

        cursor.execute("BEGIN IMMEDIATE")

        table_row = cursor.execute(
            """
            SELECT sql
            FROM sqlite_master
            WHERE type = 'table' AND name = 'tenants'
            """
        ).fetchone()

        if not table_row or not table_row[0]:
            raise RuntimeError("The tenants table does not exist")

        create_sql = table_row[0]

        column_rows = cursor.execute(
            'PRAGMA table_info("tenants")'
        ).fetchall()

        columns = {row[1]: row for row in column_rows}

        missing = set(NULLABLE_TENANT_COLUMNS) - set(columns)
        if missing:
            raise RuntimeError(
                f"Missing expected tenants columns: {sorted(missing)}"
            )

        required_changes = [
            name for name in NULLABLE_TENANT_COLUMNS
            if columns[name][3] == 1
        ]

        if not required_changes:
            raw.rollback()
            cursor.execute("PRAGMA foreign_keys=ON")
            if cursor.execute("PRAGMA foreign_keys").fetchone()[0] != 1:
                raise RuntimeError("Could not restore SQLite foreign key enforcement")
            return False

        indexes = cursor.execute(
            """
            SELECT sql
            FROM sqlite_master
            WHERE type = 'index'
              AND tbl_name = 'tenants'
              AND sql IS NOT NULL
            """
        ).fetchall()

        new_sql = re.sub(
            r"(?i)^CREATE TABLE\s+(?:IF NOT EXISTS\s+)?[`\"\[]?tenants[`\"\]]?",
            "CREATE TABLE tenants__new",
            create_sql,
            count=1,
        )

        if new_sql == create_sql:
            raise RuntimeError("Could not safely identify tenants table definition")

        for name in required_changes:
            pattern = (
                rf'(?i)(["`\[]?{re.escape(name)}["`\]]?\s+[^,\n]+?)'
                rf'\s+NOT\s+NULL(?=\s*[,])'
            )
            new_sql, count = re.subn(pattern, r"\1", new_sql, count=1)

            if count != 1:
                raise RuntimeError(
                    f"Could not safely remove NOT NULL from {name}"
                )

        cursor.execute(new_sql)

        quoted_columns = ", ".join(
            f'"{row[1]}"' for row in column_rows
        )

        cursor.execute(
            f"""
            INSERT INTO tenants__new ({quoted_columns})
            SELECT {quoted_columns}
            FROM tenants
            """
        )

        cursor.execute("DROP TABLE tenants")
        cursor.execute(
            "ALTER TABLE tenants__new RENAME TO tenants"
        )

        for (index_sql,) in indexes:
            cursor.execute(index_sql)

        violations = cursor.execute(
            "PRAGMA foreign_key_check"
        ).fetchall()

        if violations:
            raise RuntimeError(
                f"Foreign key violations after tenants migration: {violations}"
            )

        raw.commit()

        cursor.execute("PRAGMA foreign_keys=ON")
        if cursor.execute("PRAGMA foreign_keys").fetchone()[0] != 1:
            raise RuntimeError("Could not restore SQLite foreign key enforcement")

        return True

    except Exception:
        raw.rollback()
        try:
            cursor.execute("PRAGMA foreign_keys=ON")
        except Exception:
            pass
        raise

    finally:
        cursor.close()
        raw.close()
