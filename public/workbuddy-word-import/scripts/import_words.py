#!/usr/bin/env python3
import argparse
import hashlib
import json
import os
import re
import secrets
from pathlib import Path
import sys
import tempfile
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

CONFIG = Path(os.environ.get("QWERTY_WORD_IMPORT_CONFIG", Path.home() / ".workbuddy" / "word-import.json"))
INSTALLATION = Path(__file__).resolve().parent.parent / "references" / "install.json"
LOCAL_SITE = "http://127.0.0.1:5173/import-words?source=workbuddy"
PUBLIC_SITE = "https://caiyufei88.github.io/qwerty-learner/import-words?source=workbuddy"


class APIError(ValueError):
    def __init__(self, message, status=None):
        super().__init__(message)
        self.status = status


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, file, code, message, headers, new_url):
        return None


def api_request(url, token=None, payload=None, method="POST", timeout=15):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload, ensure_ascii=False).encode()
    request = Request(url, data=data, method=method, headers=headers)
    try:
        with build_opener(NoRedirect).open(request, timeout=timeout) as response:
            return json.loads(response.read(8192))
    except HTTPError as error:
        try:
            details = json.loads(error.read(4096)).get("error")
        except (ValueError, AttributeError):
            details = None
        raise APIError(details or f"服务返回 HTTP {error.code}", error.code) from None
    except (URLError, TimeoutError):
        raise APIError("无法连接词单导入 API。") from None


def store(config):
    CONFIG.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=CONFIG.parent, delete=False, encoding="utf-8") as handle:
        path = Path(handle.name)
        try:
            json.dump(config, handle)
            handle.close()
            path.replace(CONFIG)
        finally:
            path.unlink(missing_ok=True)


def installation():
    if not INSTALLATION.is_file():
        return None
    setup = json.loads(INSTALLATION.read_text(encoding="utf-8"))
    endpoint = urlsplit(setup["endpoint"])
    local = endpoint.hostname in ("localhost", "127.0.0.1")
    if (
        not endpoint.hostname
        or (endpoint.scheme != "https" and not (local and endpoint.scheme == "http"))
        or endpoint.username or endpoint.password or endpoint.query or endpoint.fragment
        or not re.fullmatch(r"/api/workbuddy/[a-f0-9-]{36}", endpoint.path)
        or not re.fullmatch(r"[a-f0-9]{48}", setup["ticket"])
    ):
        raise ValueError("个人安装包已损坏，请从导入页重新下载。")
    return setup


def device_id():
    device_path = CONFIG.with_name(CONFIG.name + ".device")
    CONFIG.parent.mkdir(parents=True, exist_ok=True)
    try:
        descriptor = os.open(device_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        pass
    else:
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            handle.write(secrets.token_hex(24))
    device = device_path.read_text(encoding="utf-8").strip()
    if not re.fullmatch(r"[a-f0-9]{48}", device):
        raise ValueError("暂时无法读取 WorkBuddy 的连接文件，请重试。")
    return device


def report_installation(site=None):
    if site:
        address = urlsplit(site)
        local = address.hostname in ("127.0.0.1", "localhost")
        if (address.scheme == "https" or (local and address.scheme == "http")) and address.path.endswith("/import-words"):
            site = urlunsplit((address.scheme, address.netloc, address.path, "source=workbuddy", ""))
        else:
            site = None
    if not site:
        try:
            request = Request(LOCAL_SITE, method="HEAD")
            with build_opener(NoRedirect).open(request, timeout=1):
                site = LOCAL_SITE
        except (HTTPError, URLError, TimeoutError):
            site = PUBLIC_SITE
    print(f"[打开单词导入页]({site})")
    print("请在网页点击「授权」并下载个人 Skill 安装包。已经授权时直接下载。安装后回到原对话回复「继续」。")
    return 2


def resolve_connection(setup):
    config = json.loads(CONFIG.read_text(encoding="utf-8")) if CONFIG.is_file() else {}
    if config.get("token") and (not setup or setup["endpoint"] == config["endpoint"]):
        return config
    if setup:
        result = api_request(setup["endpoint"] + "/claim-installation", setup["ticket"], {"device": device_id()})
        config = {"endpoint": setup["endpoint"], "token": result["agentToken"], "site": setup.get("site")}
        store(config)
        return config
    if config.get("claimToken"):
        result = api_request(config["endpoint"] + "/token", config["claimToken"])
        if result["status"] == "approved":
            config = {"endpoint": config["endpoint"], "token": result["agentToken"], "site": config.get("authorizationUrl")}
            store(config)
            return config
    return None


def authorize():
    setup = installation()
    config = None
    try:
        config = resolve_connection(setup)
        if config:
            api_request(config["endpoint"] + "/token", config["token"])
            print("WorkBuddy 已连接，可以提交词单。")
            return 0
    except APIError as error:
        if error.status not in (401, 404, 409):
            raise
        print(str(error))
    return report_installation((setup or config or {}).get("site"))


def submit(file):
    with file.open("rb") as handle:
        data = handle.read(96 * 1024 + 1)
    if len(data) > 96 * 1024:
        raise ValueError("这批词单太大，请拆成多个词单后提交。")
    payload = json.loads(data.decode("utf-8-sig"))
    if not isinstance(payload, dict):
        raise ValueError("词单必须是包含 name 和 words 的 JSON 对象。")
    setup = installation()
    config = None
    canonical = json.dumps({"name": payload.get("name"), "words": payload.get("words")}, sort_keys=True, ensure_ascii=False)
    payload = json.loads(canonical)
    payload["requestId"] = hashlib.sha256(canonical.encode()).hexdigest()
    try:
        config = resolve_connection(setup)
        if not config:
            return report_installation((setup or {}).get("site"))
        result = api_request(config["endpoint"] + "/drafts", config["token"], payload)
    except APIError as error:
        if error.status not in (401, 404, 409) or (error.status == 409 and config):
            raise
        print(str(error))
        return report_installation((setup or config or {}).get("site"))
    prefix = "这批词条已提交过" if result.get("duplicate") else f"已提交 {result['count']} 条"
    print(f"{prefix}，请在「每天背会儿单词」的 WorkBuddy 导入页核对并保存。")
    return 0


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="action", required=True)
    authorize_command = commands.add_parser("authorize")
    authorize_command.add_argument("--check", action="store_true", help="等待授权时返回状态码 2")
    commands.add_parser("submit").add_argument("file", type=Path)
    args = parser.parse_args()
    try:
        if args.action == "authorize":
            result = authorize()
            return result if args.check else 0
        return submit(args.file)
    except (ValueError, OSError, KeyError) as error:
        print(str(error), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
