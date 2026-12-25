import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./completeLogin", () => ({ completeLogin: vi.fn(async () => {}) }));
import { completeLogin } from "./completeLogin";
import { restoreSession } from "./sessionRestore";
import { markSignedOut, clearSignedOut } from "./signedOutMark";

const answer = (status, body) => ({ ok: status < 400, status, statusText: "", json: async () => body });

describe("restoreSession", () => {
  beforeEach(() => { clearSignedOut(); completeLogin.mockClear(); vi.stubGlobal("fetch", vi.fn()); });
  afterEach(() => { clearSignedOut(); vi.unstubAllGlobals(); });

  it("signs in with what the server remembers", async () => {
    const session = { account: { id: "a" }, token: "t" };
    fetch.mockResolvedValue(answer(200, session));
    expect(await restoreSession()).toBe(true);
    expect(completeLogin).toHaveBeenCalledWith(session, { restored: true });
  });

  it("leaves a first visit, a server error and no network to the login screen", async () => {
    fetch.mockResolvedValueOnce(answer(204)).mockResolvedValueOnce(answer(500, {})).mockRejectedValueOnce(new TypeError("offline"));
    for (let i = 0; i < 3; i++) expect(await restoreSession()).toBe(false);
    expect(completeLogin).not.toHaveBeenCalled();
  });

  it("never signs back in after signing out, and finishes a sign-out made offline", async () => {
    markSignedOut();
    fetch.mockResolvedValue(answer(204));
    expect(await restoreSession()).toBe(false);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/auth/logout"]);
  });

  it("passes a failed download of the account on to the caller", async () => {
    fetch.mockResolvedValue(answer(200, { account: { id: "a" }, token: "t" }));
    completeLogin.mockRejectedValueOnce(new Error("load"));
    await expect(restoreSession()).rejects.toThrow("load");
  });
});
