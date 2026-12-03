import sqlite3

from sqlalchemy import create_engine, text

from app.tenant_schema import migrate_tenant_standalone_schema


def _create_legacy_database(path):
    connection = sqlite3.connect(path)
    connection.execute("PRAGMA foreign_keys=ON")

    connection.executescript(
        """
        CREATE TABLE properties (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL
        );

        CREATE TABLE customer_accounts (
            id INTEGER PRIMARY KEY
        );

        CREATE TABLE tenants (
            id INTEGER NOT NULL,
            name VARCHAR(100) NOT NULL,
            phone VARCHAR(20),
            email VARCHAR(255),
            national_id VARCHAR(50),
            property_id INTEGER NOT NULL,
            contract_start_date DATETIME NOT NULL,
            contract_end_date DATETIME NOT NULL,
            monthly_rent FLOAT,
            deposit_amount FLOAT,
            status VARCHAR(9),
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME,
            customer_account_id INTEGER REFERENCES customer_accounts(id),
            PRIMARY KEY (id),
            FOREIGN KEY(property_id) REFERENCES properties(id)
        );

        CREATE INDEX ix_tenants_id ON tenants (id);

        CREATE TABLE contracts (
            id INTEGER PRIMARY KEY,
            tenant_id INTEGER NOT NULL,
            FOREIGN KEY(tenant_id) REFERENCES tenants(id)
        );

        CREATE TABLE lease_submissions (
            id INTEGER PRIMARY KEY,
            tenant_id INTEGER NOT NULL,
            FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
        );

        INSERT INTO properties (id, name) VALUES (1, 'Property one');
        INSERT INTO customer_accounts (id) VALUES (1);

        INSERT INTO tenants (
            id, name, property_id, contract_start_date,
            contract_end_date, monthly_rent, deposit_amount,
            status, customer_account_id
        ) VALUES (
            10, 'Existing tenant', 1, '2026-01-01',
            '2026-12-31', 2500, 500, 'ACTIVE', 1
        );

        INSERT INTO contracts (id, tenant_id) VALUES (100, 10);
        INSERT INTO lease_submissions (id, tenant_id) VALUES (200, 10);
        """
    )

    connection.commit()
    connection.close()


def test_tenant_can_be_independent_without_losing_existing_relations(tmp_path):
    database_path = tmp_path / "tenant_migration.db"
    _create_legacy_database(database_path)

    engine = create_engine(f"sqlite:///{database_path}")

    try:
        # Enable FK enforcement on the connection before migration.
        with engine.connect() as connection:
            connection.execute(text("PRAGMA foreign_keys=ON"))
            connection.commit()

        assert migrate_tenant_standalone_schema(engine) is True

        with engine.connect() as connection:
            columns = {
                row[1]: row
                for row in connection.execute(
                    text('PRAGMA table_info("tenants")')
                )
            }

            for name in (
                "property_id",
                "contract_start_date",
                "contract_end_date",
            ):
                assert columns[name][3] == 0

            existing = connection.execute(
                text(
                    """
                    SELECT name, property_id, contract_start_date,
                           contract_end_date, monthly_rent,
                           deposit_amount, customer_account_id
                    FROM tenants WHERE id=10
                    """
                )
            ).one()

            assert tuple(existing) == (
                "Existing tenant",
                1,
                "2026-01-01",
                "2026-12-31",
                2500.0,
                500.0,
                1,
            )

            assert connection.execute(
                text("SELECT tenant_id FROM contracts WHERE id=100")
            ).scalar_one() == 10

            assert connection.execute(
                text(
                    "SELECT tenant_id FROM lease_submissions WHERE id=200"
                )
            ).scalar_one() == 10

            connection.execute(
                text(
                    """
                    INSERT INTO tenants (id, name, property_id,
                                         contract_start_date,
                                         contract_end_date)
                    VALUES (11, 'Standalone tenant', NULL, NULL, NULL)
                    """
                )
            )
            connection.commit()

            standalone = connection.execute(
                text(
                    """
                    SELECT name, property_id, contract_start_date,
                           contract_end_date
                    FROM tenants WHERE id=11
                    """
                )
            ).one()

            assert tuple(standalone) == (
                "Standalone tenant", None, None, None
            )

            violations = connection.execute(
                text("PRAGMA foreign_key_check")
            ).all()
            assert violations == []

        # A second run must be a no-op and must restore FK enforcement.
        assert migrate_tenant_standalone_schema(engine) is False

        with engine.connect() as connection:
            assert connection.execute(
                text("PRAGMA foreign_keys")
            ).scalar_one() == 1

    finally:
        engine.dispose()
