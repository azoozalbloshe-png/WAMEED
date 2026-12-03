from datetime import datetime, timedelta

from app.models.user import AuditLog, RolePolicy
from app.tests.test_platform import estate
from app.tests.test_saas import make


def test_recent_activity_is_scoped_ordered_limited_and_excludes_files(
    client, db, estate
):
    owner, prop, tenant, contract, headers, other = estate

    base_time = datetime(2026, 1, 1, 12, 0, 0)

    events = [
        AuditLog(
            actor_user_id=owner.id,
            customer_account_id=owner.customer_account_id,
            action='property.update',
            target_type='properties',
            target_id=str(prop.id),
            created_at=base_time + timedelta(minutes=i),
        )
        for i in range(10)
    ]

    events.extend([
        AuditLog(
            actor_user_id=owner.id,
            customer_account_id=owner.customer_account_id,
            action='file.create',
            target_type='properties',
            target_id=str(prop.id),
            created_at=base_time + timedelta(minutes=20),
        ),
        AuditLog(
            actor_user_id=owner.id,
            customer_account_id=owner.customer_account_id + 999,
            action='property.update',
            target_type='properties',
            target_id=str(prop.id),
            created_at=base_time + timedelta(minutes=30),
        ),
    ])

    db.add_all(events)
    db.commit()

    response = client.get(
        '/api/real-estate/dashboard/recent-activity',
        headers=headers,
    )

    assert response.status_code == 200, response.text
    result = response.json()

    assert len(result) == 5
    assert all(item['action'] == 'property.update' for item in result)

    expected_ids = [
        event.id
        for event in sorted(
            events[:10],
            key=lambda item: (item.created_at, item.id),
            reverse=True,
        )[:5]
    ]
    assert [item['id'] for item in result] == expected_ids

    page_response = client.get(
        '/api/real-estate/activity-log?limit=20&skip=0',
        headers=headers,
    )
    assert page_response.status_code == 200, page_response.text
    page = page_response.json()
    assert page['total'] == 10
    assert page['skip'] == 0
    assert page['limit'] == 20
    assert len(page['items']) == 10

    next_response = client.get(
        '/api/real-estate/activity-log?limit=20&skip=5',
        headers=headers,
    )
    assert next_response.status_code == 200
    assert len(next_response.json()['items']) == 5

    other_response = client.get(
        '/api/real-estate/dashboard/recent-activity',
        headers=other,
    )
    assert other_response.status_code == 200
    assert other_response.json() == []


def test_recent_activity_respects_partial_resource_permissions(
    client, db, estate
):
    owner, prop, tenant, contract, headers, other = estate

    db.add_all([
        AuditLog(
            actor_user_id=owner.id,
            customer_account_id=owner.customer_account_id,
            action='property.update',
            target_type='properties',
            target_id=str(prop.id),
            created_at=datetime(2026, 1, 1, 12, 0, 0),
        ),
        AuditLog(
            actor_user_id=owner.id,
            customer_account_id=owner.customer_account_id,
            action='contract.create',
            target_type='contracts',
            target_id=str(contract.id),
            created_at=datetime(2026, 1, 1, 12, 1, 0),
        ),
    ])

    policy = RolePolicy(
        role='admin',
        permissions=['properties:read'],
    )
    db.add(policy)
    db.commit()

    response = client.get(
        '/api/real-estate/dashboard/recent-activity',
        headers=headers,
    )

    assert response.status_code == 200, response.text
    result = response.json()

    assert result
    assert {item['resource'] for item in result} == {'properties'}
    assert {item['action'] for item in result} == {'property.update'}

    full_response = client.get(
        '/api/real-estate/activity-log?limit=20',
        headers=headers,
    )
    assert full_response.status_code == 200
    full_items = full_response.json()['items']
    assert full_items
    assert {item['resource'] for item in full_items} == {'properties'}


def test_activity_log_filters_and_account_scoped_actor_name(
    client, db, estate
):
    owner, prop, tenant, contract, headers, other_headers = estate

    member = make(db, 'activitymember')
    member.customer_account_id = owner.customer_account_id
    member.full_name = 'موظف العمليات'

    outsider = make(db, 'activityoutsider')
    outsider.full_name = 'مستخدم خارجي'
    db.commit()

    db.add_all([
        AuditLog(
            actor_user_id=member.id,
            customer_account_id=owner.customer_account_id,
            action='property.update',
            target_type='properties',
            target_id=str(prop.id),
            details='تحديث بيانات العقار',
            created_at=datetime(2026, 1, 10, 10, 0, 0),
        ),
        AuditLog(
            actor_user_id=outsider.id,
            customer_account_id=owner.customer_account_id,
            action='property.archive',
            target_type='properties',
            target_id=str(prop.id),
            details='سجل من مستخدم آخر',
            created_at=datetime(2026, 1, 11, 10, 0, 0),
        ),
    ])
    db.commit()

    by_actor = client.get(
        '/api/real-estate/activity-log?limit=20&q=موظف العمليات',
        headers=headers,
    )
    assert by_actor.status_code == 200, by_actor.text
    actor_items = by_actor.json()['items']
    assert len(actor_items) == 1
    assert actor_items[0]['actor_name'] == 'موظف العمليات'

    by_details = client.get(
        '/api/real-estate/activity-log?limit=20&q=بيانات العقار',
        headers=headers,
    )
    assert by_details.status_code == 200, by_details.text
    assert len(by_details.json()['items']) == 1

    by_filters = client.get(
        '/api/real-estate/activity-log?limit=20&resource=properties'
        '&action=property.update&date_from=2026-01-10&date_to=2026-01-10',
        headers=headers,
    )
    assert by_filters.status_code == 200, by_filters.text
    filtered = by_filters.json()
    assert filtered['total'] == 1
    assert len(filtered['items']) == 1
    assert filtered['items'][0]['actor_name'] == 'موظف العمليات'

    cross_account_actor = client.get(
        '/api/real-estate/activity-log?limit=20&date_from=2026-01-11'
        '&date_to=2026-01-11',
        headers=headers,
    )
    assert cross_account_actor.status_code == 200, cross_account_actor.text
    cross_items = cross_account_actor.json()['items']
    assert len(cross_items) == 1
    assert cross_items[0]['actor_name'] == ''

    hidden_actor_search = client.get(
        '/api/real-estate/activity-log?limit=20&q=مستخدم خارجي',
        headers=headers,
    )
    assert hidden_actor_search.status_code == 200
    assert hidden_actor_search.json()['items'] == []

    invalid_range = client.get(
        '/api/real-estate/activity-log?limit=20'
        '&date_from=2026-01-12&date_to=2026-01-10',
        headers=headers,
    )
    assert invalid_range.status_code == 422

    dashboard = client.get(
        '/api/real-estate/dashboard/recent-activity',
        headers=headers,
    )
    assert dashboard.status_code == 200, dashboard.text
    assert any(
        item['actor_name'] == 'موظف العمليات'
        for item in dashboard.json()
    )
