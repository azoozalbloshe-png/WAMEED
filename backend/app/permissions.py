from datetime import datetime

from fastapi import Depends, HTTPException, Request

from app.database import get_db
from app.models.user import RolePolicy, CustomerAccount
from app.routers.auth import get_current_active_user


RESOURCES = (
    'properties',
    'units',
    'tenants',
    'contracts',
    'payments',
    'expenses',
    'maintenance',
    'meters',
    'dashboard',
)

ACTIONS = ('read', 'write', 'create', 'update', 'delete')

ALL = [
    f'{resource}:{action}'
    for resource in RESOURCES
    for action in ACTIONS
]

# الأرشفة والاستعادة صلاحيتان مستقلتان عن الحذف النهائي.
ALL += [
    'properties:archive',
    'units:archive',
    'maintenance:archive',
]


DEFAULTS = {
    'admin': [
        f'{r}:{a}' for r in RESOURCES for a in ('read', 'write')
    ] + ['properties:archive', 'units:archive', 'maintenance:archive'],

    'manager': [
        f'{r}:{a}' for r in RESOURCES for a in ('read', 'write')
    ] + ['properties:archive', 'units:archive', 'maintenance:archive'],

    'accountant': [
        f'{r}:read' for r in RESOURCES
    ] + ['payments:write', 'expenses:write'],

    'employee': [
        f'{r}:read' for r in RESOURCES
    ],

    'user': [
        f'{r}:read' for r in RESOURCES
    ],

    'superadmin': [
        f'{r}:read' for r in RESOURCES
    ],
}


def _has_permission(permissions, resource, action):
    if f'{resource}:{action}' in permissions:
        return True

    # التوافق مع الصلاحيات القديمة.
    # write يمنح create/update/delete فقط، ولا يمنح archive.
    return (
        action in ('create', 'update', 'delete')
        and f'{resource}:write' in permissions
    )


async def require_business_permission(
    request: Request,
    user=Depends(get_current_active_user),
    db=Depends(get_db),
):
    if user.role == 'super_admin' and user.is_superuser:
        return

    account = db.get(CustomerAccount, user.customer_account_id)

    if (
        request.method not in ('GET', 'HEAD')
        and account
        and account.subscription_expires_at
        and account.subscription_expires_at
        <= datetime.now(account.subscription_expires_at.tzinfo)
    ):
        raise HTTPException(
            402,
            'Your subscription expired. You can still view your records. '
            'Contact administration to renew.',
        )

    resource = (
        request.url.path
        .removeprefix('/api/real-estate/')
        .split('/')[0]
    )

    action = (
        'read'
        if request.method in ('GET', 'HEAD')
        else 'create'
        if request.method == 'POST'
        else 'delete'
        if request.method == 'DELETE'
        else 'update'
    )

    policy = db.get(RolePolicy, user.role)
    permissions = (
        policy.permissions
        if policy
        else DEFAULTS.get(user.role, [])
    )

    if not _has_permission(permissions, resource, action):
        raise HTTPException(
            403,
            'You do not have permission to perform this action.',
        )


def allowed(db, user, resource, action='read'):
    if user.role == 'super_admin' and user.is_superuser:
        return True

    policy = db.get(RolePolicy, user.role)
    permissions = (
        policy.permissions
        if policy
        else DEFAULTS.get(user.role, [])
    )

    return _has_permission(permissions, resource, action)


def ensure(db, user, resource, action='read'):
    if not allowed(db, user, resource, action):
        raise HTTPException(
            403,
            'You do not have permission to perform this action.',
        )

    account = db.get(CustomerAccount, user.customer_account_id)

    if (
        action != 'read'
        and account
        and account.subscription_expires_at
        and account.subscription_expires_at
        <= datetime.now(account.subscription_expires_at.tzinfo)
    ):
        raise HTTPException(
            402,
            'Your subscription expired. Contact administration to renew.',
        )
