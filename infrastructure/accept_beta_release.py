"""Bounded opt-in beta acceptance using newly registered synthetic accounts only.

No provider messages, customer fixtures, admin tokens or load tests. Tokens stay in
memory. The receipt records exact fixture identities for guarded operator cleanup.
"""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import datetime
import http.cookiejar
import json
from pathlib import Path
import secrets
import urllib.error
import urllib.parse
import urllib.request


BASE = 'https://35-244-31-192.sslip.io'


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Client:
    def __init__(self, token=None, browser=False):
        self.token, self.browser = token, browser
        self.cookies = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPCookieProcessor(self.cookies))

    def request(self, path, method='GET', body=None, expected=(200,), content_type='application/json', csrf=True):
        headers = {'Content-Type': content_type}
        if self.token:
            headers['Authorization'] = 'Bearer ' + self.token
        if self.browser and csrf:
            headers.update({'Origin': BASE, 'X-MyAaptha-Web': '1'})
        if isinstance(body, dict):
            body = json.dumps(body).encode()
        req = urllib.request.Request(BASE + path, data=body, headers=headers, method=method)
        try:
            response = self.opener.open(req, timeout=40)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            raw = response.read()
            if response.status not in expected:
                raise AssertionError(f'{method} {path}: expected {expected}, received {response.status}')
            value = json.loads(raw) if raw and 'json' in response.headers.get('Content-Type', '') else raw
            return response.status, value

    def data(self, *args, **kwargs):
        return self.request(*args, **kwargs)[1]


def multipart(fields, file=None):
    boundary = 'myaaptha' + secrets.token_hex(12)
    parts = []
    for name, value in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    if file:
        name, kind, data = file
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{name}"\r\nContent-Type: {kind}\r\n\r\n'.encode() + data + b'\r\n')
    return b''.join(parts) + f'--{boundary}--\r\n'.encode(), 'multipart/form-data; boundary=' + boundary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--allow-beta-writes', action='store_true')
    parser.add_argument('--receipt', type=Path, required=True)
    args = parser.parse_args()
    if not args.allow_beta_writes:
        parser.error('Explicit --allow-beta-writes is required; only the fixed beta host is supported')
    if args.receipt.exists():
        parser.error('Receipt already exists; inspect and clean up that attempt before another run')
    receipt = {'baseUrl': BASE, 'startedAtUtc': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'accounts': [], 'checks': [], 'passed': False}
    args.receipt.parent.mkdir(parents=True, exist_ok=True)

    def save():
        args.receipt.write_text(json.dumps(receipt, indent=2) + '\n', encoding='utf-8')

    def passed(label):
        receipt['checks'].append(label)
        save()
        print('PASS: ' + label, flush=True)

    public = Client()
    sessions = []
    media_cleanup = None
    browser = Client(browser=True)
    try:
        assert public.data('/actuator/health')['status'] == 'UP'
        for _ in range(3):
            username, password = 'release05' + secrets.token_hex(5), secrets.token_urlsafe(28)
            user = public.data('/api/users', 'POST', {'username': username, 'password': password, 'phoneNumber': '+1998' + str(secrets.randbelow(10**10)).zfill(10)})
            receipt['accounts'].append({'id': user['id'], 'username': username})
            save()
            session = public.data('/api/auth/login', 'POST', {'identifier': username, 'password': password})
            sessions.append(session)
            if len(sessions) == 2:
                browser.data('/api/web-auth/login', 'POST', {'identifier': username, 'password': password})
        a, b, c = [Client(s['accessToken']) for s in sessions]
        aid, bid, cid = [u['id'] for u in receipt['accounts']]
        assert browser.data('/api/auth/me')['id'] == bid
        assert b.data('/api/auth/me')['id'] == bid
        assert all(cookie.secure and cookie.has_nonstandard_attr('HttpOnly') for cookie in browser.cookies)
        assert {cookie.name for cookie in browser.cookies} == {'__Host-myaaptha_access', '__Host-myaaptha_refresh'}
        browser.request('/api/web-auth/refresh', 'POST', expected=(403,), csrf=False)
        browser.data('/api/web-auth/refresh', 'POST')
        passed('Independent bearer/browser-cookie sessions; secure HttpOnly cookies, refresh and missing-CSRF denial')

        circle = a.data('/api/network/circles', 'POST', {'name': 'Synthetic release acceptance', 'description': 'Temporary acceptance fixtures only'})
        circle_id = circle['id']
        receipt['circleId'] = circle_id
        save()
        path = f'/api/network/circles/{circle_id}'
        for target in [bid, cid]:
            a.data('/api/network/relationships', 'POST', {'relatedUserId': target, 'type': 'Brother', 'visibilityScope': 'FRIENDS'})
        a.data(path + '/members', 'POST', {'userId': bid})
        b.request(path + '/members', 'POST', {'userId': cid}, expected=(403,))
        image = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlS8AAAAASUVORK5CYII=')
        body, kind = multipart({'message': 'membership-release-check'}, ('synthetic.png', 'image/png', image))
        post = a.data(path + '/posts', 'POST', body, content_type=kind)
        media_cleanup = (path, post['id'])
        attachment = path + f"/posts/{post['id']}/attachment"
        assert b.data(attachment) == image
        assert any(p['id'] == post['id'] for p in browser.data(path + '/posts'))
        assert b.data(path + '/posts/search?q=membership-release-check')
        c.request(attachment, expected=(403,))
        a.data(path + f'/members/{bid}', 'DELETE')
        for endpoint in ['/posts', '/posts/search?q=membership-release-check', f"/posts/{post['id']}/attachment"]:
            b.request(path + endpoint, expected=(403,))
            browser.request(path + endpoint, expected=(403,))
        assert not any(row['id'] == circle_id for row in b.data('/api/network/circles'))
        # An unread synthetic third member permits API deletion of the uploaded media.
        a.data(path + '/members', 'POST', {'userId': cid})
        assert a.data(path + f"/posts/{post['id']}", 'DELETE')['deletedAt']
        media_cleanup = None
        a.request(attachment, expected=(404,))
        passed('Removed member denied history/search/attachment in cookie and bearer clients; outsider/admin checks; media deleted via API')

        a.data(path + '/members', 'POST', {'userId': bid})
        with ThreadPoolExecutor(max_workers=2) as pool:
            for index in range(4):
                marker = 'circle-race-' + str(index)
                body, kind = multipart({'message': marker})
                post = a.data(path + '/posts', 'POST', body, content_type=kind)
                read = pool.submit(browser.data, path + '/posts')
                delete = pool.submit(a.data, path + f"/posts/{post['id']}", 'DELETE')
                read.result()
                assert delete.result()['deletedAt']
                for client in [a, b, browser]:
                    row = next(p for p in client.data(path + '/posts') if p['id'] == post['id'])
                    assert row['deletedAt'] and not row['message'] and not row['attachmentUrl']
                    assert not client.data(path + '/posts/search?q=' + marker)
            outcomes = []
            for index in range(4):
                marker = 'direct-race-' + str(index)
                body, kind = multipart({'message': marker})
                message = a.data(f'/api/network/messages/with/{bid}', 'POST', body, content_type=kind)
                read = pool.submit(browser.data, f'/api/network/messages/with/{aid}')
                delete = pool.submit(a.request, f"/api/network/messages/with/{bid}/{message['id']}", 'DELETE', expected=(200, 409))
                read.result()
                code, _ = delete.result()
                outcomes.append(code)
                for client, peer in [(a, bid), (b, aid), (browser, aid)]:
                    row = next(p for p in client.data(f'/api/network/messages/with/{peer}') if p['id'] == message['id'])
                    if code == 200:
                        assert row['deletedAt'] and not row['message'] and not row['attachmentUrl']
                        assert not client.data(f'/api/network/messages/with/{peer}/search?q=' + marker)
                    else:
                        assert row['readAt'] and row['message'] == marker and not row['canDeleteForAll']
            receipt['directRaceOutcomes'] = outcomes
        passed('Four circle and four direct concurrent read/delete trials; later cookie/bearer reads and searches preserve the committed outcome')

        csv = b'Date,Description,Debit,Credit\n01/02/2026,Salary synthetic,,1000\n02/02/2026,Grocery synthetic,100,\n'
        body, kind = multipart({}, ('synthetic.csv', 'text/csv', csv))
        preview_path = '/api/finance/statements/preview?zone=Asia%2FKolkata&account=release-acceptance'
        preview = a.data(preview_path, 'POST', body, content_type=kind)
        commit = {'account': 'release-acceptance', 'rows': preview['rows']}
        assert a.data('/api/finance/statements/commit', 'POST', commit) == {'imported': 2, 'duplicates': 0}
        assert a.data('/api/finance/statements/commit', 'POST', commit) == {'imported': 0, 'duplicates': 2}
        assert all(r['duplicate'] for r in a.data(preview_path, 'POST', body, content_type=kind)['rows'])
        def report(client=a, anchor='2026-02', zone='Asia/Kolkata', period='MONTH'):
            return client.data('/api/finance/reports?' + urllib.parse.urlencode({'period': period, 'anchor': anchor, 'zone': zone}))
        assert report()['income'] == 1000 and report()['spending'] == 100
        assert not report(b)['transactions']
        boundary = a.data('/api/finance/transactions', 'POST', {'amount': 7, 'direction': 'EXPENSE', 'category': 'OTHER', 'merchant': 'Synthetic boundary', 'description': 'UTC boundary acceptance', 'occurredAt': '2026-03-31T18:30:00Z'})
        assert not any(t['id'] == boundary['id'] for t in report(anchor='2026-03')['transactions'])
        assert any(t['id'] == boundary['id'] for t in report(anchor='2026-04')['transactions'])
        assert any(t['id'] == boundary['id'] for t in report(anchor='2026-03', zone='UTC')['transactions'])
        assert not any(t['id'] == boundary['id'] for t in report(anchor='2026-03', period='QUARTER')['transactions'])
        assert any(t['id'] == boundary['id'] for t in report(anchor='2026-04', period='QUARTER')['transactions'])
        assert any(t['id'] == boundary['id'] for t in report(period='YEAR')['transactions'])
        for transaction in report(period='YEAR')['transactions']:
            a.request('/api/finance/transactions/' + str(transaction['id']), 'DELETE', expected=(204,))
        passed('Real CSV preview/commit/reimport deduplication, owner isolation, exact UTC/local month and quarter boundaries, yearly inclusion and transaction cleanup')
        browser.request('/api/web-auth/logout', 'POST', expected=(204,))
        browser.request('/api/auth/me', expected=(401,))
        refreshed = public.data('/api/auth/refresh', 'POST', {'refreshToken': sessions[0]['refreshToken']})
        sessions[0] = refreshed
        public.request('/api/auth/refresh', 'POST', {'refreshToken': 'invalid-synthetic-refresh'}, expected=(401,))
        passed('Cookie logout removes API access; independent native refresh remains functional')
        receipt['passed'] = True
    finally:
        if media_cleanup and len(sessions) == 3:
            try:
                owner = Client(sessions[0]['accessToken'])
                media_path, post_id = media_cleanup
                owner.data(media_path + '/members', 'POST', {'userId': receipt['accounts'][2]['id']})
                owner.data(media_path + f'/posts/{post_id}', 'DELETE')
            except Exception:
                receipt['mediaCleanupNeedsReview'] = True
        for session in sessions:
            try:
                public.request('/api/auth/logout', 'POST', {'refreshToken': session['refreshToken']}, expected=(204,))
            except Exception:
                receipt['sessionCleanupNeedsReview'] = True
        receipt['finishedAtUtc'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
        receipt['limits'] = 'Synthetic live API clients; physical device, provider delivery, independent security and full capacity acceptance remain separate. Exact recorded fixture accounts/circle require guarded operator cleanup.'
        save()


if __name__ == '__main__':
    main()
