#!/usr/bin/env python3
"""A small client of the Model Context Protocol, to try "given mcp" with: it calls tools one after the other, answers what the
person is asked, and writes down all that it gets.
  mcp.py [--before] [--says yes|no|away|nobody|blind|WORDS] [--thinks SECONDS] [--within SECONDS] [--quiet] [--until TEXT --then cancel|leave|kill] GIVEN [ITS OPTIONS] -- TOOL ARGS [TOOL ARGS …]
--before: speaks the version before this one, which begins with a hello. blind: says yes without the number at the end.
--quiet: doesn't ask how far it is.
--until, --then: when TEXT comes by, takes the call back, closes the line, or kills the server.
--within: no call takes longer, with the time that the person thinks."""
import json, signal, subprocess, sys, time

opts, words = {}, sys.argv[1:]
while words[0].startswith("--"):
    o = words.pop(0)[2:]
    opts[o] = True if o in ("before", "quiet") else words.pop(0)
cut = words.index("--"); server, calls = words[:cut], words[cut + 1:]
old, says = "before" in opts, opts.get("says", "yes")
can = {} if says == "nobody" else {"elicitation": {"form": {}}}
p = subprocess.Popen([server[0], "mcp", *server[1:]], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
n = 0
def send(v): p.stdin.write(json.dumps({"jsonrpc": "2.0", **v}) + "\n"); p.stdin.flush()
def request(method, params, token=None):
    global n; n += 1
    meta = {} if old else {"io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": can}
    if token: meta["progressToken"] = token
    send({"id": n, "method": method, "params": {**params, **({"_meta": meta} if meta else {})}})
    return n
def get():
    l = p.stdout.readline()
    if not l: sys.exit("the server is gone")
    v = json.loads(l); assert v["jsonrpc"] == "2.0", v
    return v
def reply(asked):
    fields = asked["requestedSchema"]["properties"]; assert set(fields) <= {"answer", "number"}, asked
    print("ASKED:", asked["message"]); time.sleep(int(opts.get("thinks", 0)))
    if says == "no": return {"action": "decline"}
    if says == "away": return {"action": "cancel"}
    if "number" in fields: return {"action": "accept", "content": {"number": "" if says == "blind" else asked["message"].strip().split()[-1]}}
    return {"action": "accept", "content": {"answer": says} if "answer" in fields else {}}
def answer(i):
    while (v := get()).get("id") != i or "method" in v: pass
    return v

if old:
    v = answer(request("initialize", {"protocolVersion": "2025-11-25", "capabilities": can, "clientInfo": {"name": "try", "version": "1"}}))
    assert v["result"]["protocolVersion"] == "2025-11-25", v
    send({"method": "notifications/initialized"})
else:
    v = answer(request("server/discover", {}))
    assert "2026-07-28" in v["result"]["supportedVersions"], v
tools = {t["name"]: t for t in answer(request("tools/list", {}))["result"]["tools"]}

for name, args in zip(calls[::2], calls[1::2]):
    if name == "rpc": print("RPC:", json.dumps(answer(request(args, {})))); continue
    args = json.loads(args); extra = {}; since = time.time(); leave = False; again = 0
    while True:
        token = None if "quiet" in opts else f"t{n}"; last = 0
        i = request("tools/call", {"name": name, "arguments": args, **extra}, token)
        while True:
            v = get()
            if v.get("method") == "notifications/progress":
                assert v["params"]["progressToken"] == token and v["params"]["progress"] > last, v
                last = v["params"]["progress"]; print("PROGRESS:", v["params"]["message"])
                if opts.get("until", "\0") in v["params"]["message"]:
                    then = opts["then"]; del opts["until"]
                    if then == "cancel": send({"method": "notifications/cancelled", "params": {"requestId": i}}); leave = True; break
                    if then == "leave": p.stdin.close(); print("it ended with", p.wait(30)); sys.exit()
                    if then == "kill": p.send_signal(signal.SIGKILL); p.wait(); sys.exit()
                continue
            if v.get("method") == "elicitation/create":
                assert old, "the new version has no requests from the server"
                send({"id": v["id"], "result": reply(v["params"])}); continue
            if "method" in v: continue
            assert v["id"] == i, v
            break
        if leave: print("TAKEN BACK"); break
        if "error" in v: print("ERROR:", json.dumps(v["error"])); break
        r = v["result"]
        if r["resultType"] == "input_required":
            assert not old and can, r
            extra = {"inputResponses": {k: reply(q["params"]) for k, q in r["inputRequests"].items()}, "requestState": r["requestState"]}
            continue
        extra = {}; took = time.time() - since; since = time.time()
        assert took <= float(opts.get("within", 1e9)), f"a call took {took} seconds"
        if (r["content"][0].get("text") or "").startswith("It isn't done yet"):
            print("AGAIN:", r["content"][0]["text"]); again += 1; assert again < 100, "it never gets done"; continue
        for c in r["content"]: print(c.get("text") or f"PICTURE: {c['mimeType']}, {len(c['data'])}")
        print("RESULT:", "a mistake" if r.get("isError") else "fine")
        break
p.stdin.close()
if "until" in opts: sys.exit(f"nothing said {opts['until']}")
sys.exit(p.wait(30))
