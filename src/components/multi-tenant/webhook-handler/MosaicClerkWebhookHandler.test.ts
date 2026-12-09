import { Webhook } from "svix";
import { describe, expect, it, vi } from "vitest";
import {
  MosaicClerkWebhookHandler,
  type MosaicClerkWebhookHandlerOptions,
} from "./MosaicClerkWebhookHandler.js";

// No mock of svix in this file. Every request is signed and verified by the REAL svix
// installed as a devDependency, so the handler is tested against the contract it ships
// with (peerDependencies.svix, see peerDependenciesMeta.svix.reason in package.json).

// ── Helpers ───────────────────────────────────────────────────────────────────

// Test-only signing secrets: "whsec_" + base64 of fixed bytes. svix requires the base64
// form; the bytes carry no meaning.
const TEST_SECRET = `whsec_${Buffer.from("mosaic-blocks-test-secret").toString("base64")}`;
const OTHER_SECRET = `whsec_${Buffer.from("another-secret-entirely").toString("base64")}`;

function signedHeaders(body: string, secret = TEST_SECRET): Record<string, string> {
  const id = "msg_test_1";
  // svix refuses a timestamp more than 5 minutes from now, so the signature is minted now.
  const timestamp = new Date();
  return {
    "svix-id": id,
    "svix-timestamp": String(Math.floor(timestamp.getTime() / 1000)),
    "svix-signature": new Webhook(secret).sign(id, timestamp, body),
  };
}

function makeRequest(body: string, headers: Record<string, string> = signedHeaders(body)): Request {
  return new Request("https://example.com/api/webhooks/clerk", {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

// ── The svix contract the handler depends on ──────────────────────────────────

describe("svix Webhook.verify() contract (installed devDependency)", () => {
  // The handler reads `evt.type` and `evt.data` from the value verify() RETURNS. svix 2.x
  // returns undefined from verify(); this pole turns red on that shape, or any other, so a
  // change of the svix range is decided by this test rather than by reading a changelog.
  it("returns the parsed event object, with the type and data the handler reads", () => {
    const event = { type: "organization.created", data: { id: "org_1", name: "Acme" } };
    const body = JSON.stringify(event);

    const verified = new Webhook(TEST_SECRET).verify(body, signedHeaders(body));

    expect(verified).toEqual(event);
    expect((verified as { type: unknown }).type).toBe("organization.created");
  });

  it("throws on a signature made with another secret", () => {
    const body = JSON.stringify({ type: "organization.created", data: {} });

    expect(() =>
      new Webhook(TEST_SECRET).verify(body, signedHeaders(body, OTHER_SECRET)),
    ).toThrow();
  });
});

// ── Handler, end to end through the real svix ─────────────────────────────────

describe("MosaicClerkWebhookHandler", () => {
  const baseOpts: MosaicClerkWebhookHandlerOptions = { webhookSecret: TEST_SECRET };

  it("returns 200 and passes the verified data for organization.created", async () => {
    const data = { id: "org_1", name: "Acme", slug: "acme" };
    const onOrganizationCreated = vi.fn();
    const res = await MosaicClerkWebhookHandler(
      makeRequest(JSON.stringify({ type: "organization.created", data })),
      { ...baseOpts, onOrganizationCreated },
    );
    expect(res.status).toBe(200);
    expect(onOrganizationCreated).toHaveBeenCalledOnce();
    expect(onOrganizationCreated).toHaveBeenCalledWith(data);
  });

  it("returns 200 for organizationMembership.created event", async () => {
    const data = {
      id: "mem_1",
      role: "org:member",
      organization: { id: "org_1", name: "Acme", slug: "acme" },
      publicUserData: { userId: "user_1", firstName: "Alice", lastName: "Smith" },
    };
    const onMembershipCreated = vi.fn();
    const res = await MosaicClerkWebhookHandler(
      makeRequest(JSON.stringify({ type: "organizationMembership.created", data })),
      { ...baseOpts, onMembershipCreated },
    );
    expect(res.status).toBe(200);
    expect(onMembershipCreated).toHaveBeenCalledWith(data);
  });

  it("returns 200 for organizationMembership.deleted event", async () => {
    const data = {
      id: "mem_1",
      role: "org:member",
      organization: { id: "org_1", name: "Acme", slug: "acme" },
      publicUserData: { userId: "user_1", firstName: "Alice", lastName: "Smith" },
    };
    const onMembershipDeleted = vi.fn();
    const res = await MosaicClerkWebhookHandler(
      makeRequest(JSON.stringify({ type: "organizationMembership.deleted", data })),
      { ...baseOpts, onMembershipDeleted },
    );
    expect(res.status).toBe(200);
    expect(onMembershipDeleted).toHaveBeenCalledWith(data);
  });

  it("returns 200 for unknown event type (graceful ignore)", async () => {
    const res = await MosaicClerkWebhookHandler(
      makeRequest(JSON.stringify({ type: "user.created", data: { id: "u1" } })),
      baseOpts,
    );
    expect(res.status).toBe(200);
  });

  it("returns 400 when svix headers are missing", async () => {
    const req = new Request("https://example.com/api/webhooks/clerk", {
      method: "POST",
      body: JSON.stringify({ type: "organization.created", data: {} }),
      headers: { "Content-Type": "application/json" },
    });
    const res = await MosaicClerkWebhookHandler(req, baseOpts);
    expect(res.status).toBe(400);
  });

  it("returns 400 and calls no callback when the body was altered after signing", async () => {
    const signedBody = JSON.stringify({ type: "organization.created", data: { id: "org_1" } });
    const tamperedBody = JSON.stringify({ type: "organization.created", data: { id: "org_2" } });
    const onOrganizationCreated = vi.fn();
    const res = await MosaicClerkWebhookHandler(
      makeRequest(tamperedBody, signedHeaders(signedBody)),
      { ...baseOpts, onOrganizationCreated },
    );
    expect(res.status).toBe(400);
    expect(onOrganizationCreated).not.toHaveBeenCalled();
  });

  it("returns 400 when the request is signed with another secret", async () => {
    const body = JSON.stringify({ type: "organization.created", data: { id: "org_1" } });
    const res = await MosaicClerkWebhookHandler(
      makeRequest(body, signedHeaders(body, OTHER_SECRET)),
      baseOpts,
    );
    expect(res.status).toBe(400);
  });

  it("returns 500 when handler throws", async () => {
    const res = await MosaicClerkWebhookHandler(
      makeRequest(JSON.stringify({ type: "organization.created", data: { id: "org_err" } })),
      {
        ...baseOpts,
        onOrganizationCreated: async () => {
          throw new Error("Convex write failed");
        },
      },
    );
    expect(res.status).toBe(500);
    expect(await res.text()).toContain("Convex write failed");
  });

  it("does not call handler when callback is not provided", async () => {
    const res = await MosaicClerkWebhookHandler(
      makeRequest(
        JSON.stringify({ type: "organization.created", data: { id: "org_1", name: "Acme" } }),
      ),
      baseOpts,
    );
    expect(res.status).toBe(200);
  });
});
