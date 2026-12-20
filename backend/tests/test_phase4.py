
from .helpers import login_as, ADMIN, ensure_partner, PARTNER


def test_dashboard_summary(client):
    login_as(client, ADMIN)
    r = client.get('/api/dashboard/summary')
    assert r.status_code == 200
    body = r.json()
    for k in ['open_incidents','active_tasks','overdue_tasks','pending_requests','maintenance_due']:
        assert k in body
        assert isinstance(body[k], int)


def test_global_search_and_activity(client):
    login_as(client, ADMIN)
    # create a record to find
    r = client.post('/api/incidents', json={'short_description':'Leaking kitchen tap searchtest','impact':2,'urgency':2})
    assert r.status_code == 201
    num = r.json()['number']

    s = client.get('/api/search', params={'q':'searchtest'})
    assert s.status_code == 200
    hits = s.json()['groups']['incidents']
    assert any(h['number'] == num for h in hits)

    a = client.get('/api/activity', params={'record_type': 'incident', 'limit': 50})
    assert a.status_code == 200
    items = a.json()['items']
    assert any(i.get('record_number') == num for i in items)


def test_notifications_for_assignment_and_read(client):
    ensure_partner(client)
    # find partner id
    login_as(client, ADMIN)
    users = client.get('/api/users').json()
    partner = next(u for u in users if u['email'] == 'p@example.com')

    r = client.post('/api/incidents', json={'short_description':'Assigned to partner','impact':3,'urgency':3,'assigned_to_id': partner['id']})
    assert r.status_code == 201
    num = r.json()['number']

    login_as(client, PARTNER)
    n = client.get('/api/notifications')
    assert n.status_code == 200
    body = n.json()
    assert body['unread'] >= 1
    assert any(it['record_number'] == num for it in body['items'])

    # mark read
    nid = next(it['id'] for it in body['items'] if it['record_number'] == num)
    rr = client.post(f'/api/notifications/{nid}/read')
    assert rr.status_code == 200
    n2 = client.get('/api/notifications')
    assert all(it['read_at'] is not None for it in n2.json()['items'] if it['id'] == nid)
