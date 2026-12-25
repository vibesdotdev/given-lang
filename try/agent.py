#!/usr/bin/env python3
"""Stands in for an agent that speaks ACP. It answers what try/ai.py would, in small parts, and does what agents do besides that:
it says other things in between, wants to run something, and asks for a file."""
import json, os, subprocess, sys

def out(o): sys.stdout.write(json.dumps({"jsonrpc": "2.0", **o}, ensure_ascii=False) + "\n"); sys.stdout.flush()
def ask(method, params):
    out({"id": "mine", "method": method, "params": params})
    return json.loads(sys.stdin.readline())
model = "small"
print("agent is starting", flush=True)
for l in sys.stdin:
    v = json.loads(l); m, p = v["method"], v["params"]
    if m == "initialize":
        assert not p["clientCapabilities"]["terminal"]
        out({"id": v["id"], "result": {"protocolVersion": 1, "agentCapabilities": {"promptCapabilities": {"image": True}}}})
    elif m == "session/new":
        assert os.path.isabs(p["cwd"]) and os.listdir(p["cwd"]) == [] and os.path.samefile(p["cwd"], os.getcwd())
        if os.environ.get("TRY_SIGNED_OUT"): out({"id": v["id"], "error": {"code": -32000, "message": "Authentication required."}}); continue
        out({"id": v["id"], "result": {"sessionId": "s1", "configOptions": [{"id": "which", "name": "Model", "category": "model", "type": "select", "currentValue": "small", "options": [{"value": "small", "name": "Small"}, {"value": "large", "name": "Large"}]}]}})
    elif m == "session/set_config_option":
        assert p["configId"] == "which"; model = p["value"]
        out({"id": v["id"], "result": {"configOptions": []}})
    elif m == "session/prompt":
        def update(u): out({"method": "session/update", "params": {"sessionId": "s1", "update": u}})
        update({"sessionUpdate": "agent_thought_chunk", "content": {"type": "text", "text": "Hm {"}})
        no = ask("session/request_permission", {"sessionId": "s1", "toolCall": {"toolCallId": "1"}, "options": [{"optionId": "y", "name": "Yes", "kind": "allow_once"}, {"optionId": "n", "name": "No", "kind": "reject_once"}]})
        assert no["result"]["outcome"] == {"outcome": "selected", "optionId": "n"}, no
        assert "error" in ask("fs/read_text_file", {"sessionId": "s1", "path": "/etc/passwd"})
        with open(os.environ["TRY_MODELS"], "a", newline="\n") as f: f.write(model + "\n")
        for b in p["prompt"][1:]: assert (b["type"], b["mimeType"], b["data"]) == ("image", "image/png", "iVBORw0="), b
        if len(p["prompt"]) > 1:
            with open(os.environ["TRY_MODELS"] + ".seen", "a", newline="\n") as f: f.write("a picture\n")
        said = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "ai.py")], input=p["prompt"][0]["text"] + "".join("\nPICTURE" for b in p["prompt"][1:]), capture_output=True, text=True).stdout
        update({"sessionUpdate": "agent_message_chunk", "content": {"type": "text", "text": "I'll look. {"}})
        update({"sessionUpdate": "tool_call", "toolCallId": "2", "title": "looks"})
        for i in range(0, len(said), 700): update({"sessionUpdate": "agent_message_chunk", "content": {"type": "text", "text": said[i:i + 700]}})
        for spent in (0.01, 0.02): update({"sessionUpdate": "usage_update", "used": 9000, "size": 200000, "cost": {"amount": spent, "currency": "USD"}})
        out({"id": v["id"], "result": {"stopReason": "end_turn" if said else "refusal"}})
