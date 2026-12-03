from datetime import datetime

from app.models.user import RolePolicy
from app.models.operations import MaintenanceRequest
from app.tests.test_platform import estate


def test_calendar_returns_contract_rent_and_maintenance(client, db, estate):
    owner, prop, tenant, contract, headers, other = estate

    response = client.post(
        '/api/real-estate/maintenance',
        headers=headers,
        json={
            'property_id': prop.id,
            'title': 'إصلاح تسرب',
            'due_date': '2026-01-16T12:00:00',
        },
    )
    assert response.status_code == 201, response.text

    response = client.get(
        '/api/real-estate/calendar/events'
        '?start=2026-01-01&end=2026-01-31',
        headers=headers,
    )
    assert response.status_code == 200, response.text

    result = response.json()
    assert result['count'] == len(result['events'])

    by_type = {}
    for event in result['events']:
        by_type.setdefault(event['type'], []).append(event)

    assert 'contract_start' in by_type
    assert by_type['contract_start'][0]['date'] == '2026-01-01'

    rent = by_type['rent_due'][0]
    assert rent['amount'] == 2100
    assert rent['date'] == '2026-01-01'
    assert rent['status'] == 'overdue'

    maintenance = by_type['maintenance'][0]
    assert maintenance['title'] == 'إصلاح تسرب'
    assert maintenance['date'] == '2026-01-16'
    assert maintenance['href'].endswith(
        f'record={response.json()["events"][-1]["id"].split(":")[-1]}'
    ) or maintenance['href'].startswith('/maintenance?record=')


def test_calendar_excludes_completed_and_archived_maintenance(
    client, db, estate
):
    owner, prop, tenant, contract, headers, other = estate

    db.add_all([
        MaintenanceRequest(
            customer_account_id=owner.customer_account_id,
            property_id=prop.id,
            title='صيانة مفتوحة',
            status='open',
            due_date=datetime(2026, 1, 18, 12),
        ),
        MaintenanceRequest(
            customer_account_id=owner.customer_account_id,
            property_id=prop.id,
            title='صيانة مكتملة',
            status='completed',
            due_date=datetime(2026, 1, 19, 12),
        ),
        MaintenanceRequest(
            customer_account_id=owner.customer_account_id,
            property_id=prop.id,
            title='صيانة مؤرشفة',
            status='open',
            due_date=datetime(2026, 1, 20, 12),
            archived_at=datetime(2026, 1, 10, 12),
        ),
    ])
    db.commit()

    response = client.get(
        '/api/real-estate/calendar/events'
        '?start=2026-01-01&end=2026-01-31',
        headers=headers,
    )
    assert response.status_code == 200, response.text

    titles = [
        event['title']
        for event in response.json()['events']
        if event['type'] == 'maintenance'
    ]
    assert 'صيانة مفتوحة' in titles
    assert 'صيانة مكتملة' not in titles
    assert 'صيانة مؤرشفة' not in titles


def test_calendar_respects_partial_resource_permissions(client, db, estate):
    owner, prop, tenant, contract, headers, other = estate

    db.add(
        MaintenanceRequest(
            customer_account_id=owner.customer_account_id,
            property_id=prop.id,
            title='صيانة تجريبية',
            status='open',
            due_date=datetime(2026, 1, 16, 12),
        )
    )
    policy = RolePolicy(role='admin', permissions=['contracts:read'])
    db.add(policy)
    db.commit()

    url = (
        '/api/real-estate/calendar/events'
        '?start=2026-01-01&end=2026-01-31'
    )

    response = client.get(url, headers=headers)
    assert response.status_code == 200, response.text
    assert {
        event['type'] for event in response.json()['events']
    } == {'contract_start'}

    policy.permissions = ['payments:read']
    db.commit()

    response = client.get(url, headers=headers)
    assert response.status_code == 200, response.text
    payment_events = response.json()['events']
    assert payment_events
    assert {event['type'] for event in payment_events} == {'rent_due'}
    assert all(event['subtitle'] == '' for event in payment_events)
    assert all(event['property_id'] is None for event in payment_events)

    policy.permissions = ['maintenance:read']
    db.commit()

    response = client.get(url, headers=headers)
    assert response.status_code == 200, response.text
    maintenance_events = response.json()['events']
    assert {event['type'] for event in maintenance_events} == {
        'maintenance'
    }

    policy.permissions = []
    db.commit()

    response = client.get(url, headers=headers)
    assert response.status_code == 403


def test_calendar_is_scoped_by_account_and_property(client, db, estate):
    owner, prop, tenant, contract, headers, other = estate

    url = (
        '/api/real-estate/calendar/events'
        '?start=2026-01-01&end=2026-01-31'
    )

    response = client.get(url, headers=other)
    assert response.status_code == 200, response.text
    assert response.json()['events'] == []

    response = client.get(
        url + f'&property_id={prop.id}',
        headers=other,
    )
    assert response.status_code == 404

    response = client.get(
        url + f'&property_id={prop.id}',
        headers=headers,
    )
    assert response.status_code == 200, response.text
    assert all(
        event['property_id'] == prop.id
        for event in response.json()['events']
        if event['property_id'] is not None
    )


def test_calendar_rejects_invalid_date_ranges(client, estate):
    owner, prop, tenant, contract, headers, other = estate

    reversed_range = client.get(
        '/api/real-estate/calendar/events'
        '?start=2026-02-01&end=2026-01-01',
        headers=headers,
    )
    assert reversed_range.status_code == 422

    oversized_range = client.get(
        '/api/real-estate/calendar/events'
        '?start=2026-01-01&end=2027-01-03',
        headers=headers,
    )
    assert oversized_range.status_code == 422
