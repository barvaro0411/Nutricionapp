jest.mock("@supabase/supabase-js", () => ({ createClient: jest.fn() }));
let createClient;
const owner = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
let client, env, fetchMock;
beforeEach(() => {
  jest.spyOn(crypto.subtle, 'digest').mockImplementation(async (_, bytes) => {
    const hash = require('node:crypto').createHash('sha256').update(Buffer.from(bytes)).digest();
    return hash.buffer.slice(hash.byteOffset, hash.byteOffset + hash.byteLength);
  });
  jest.resetModules();
  ({ createClient } = require("@supabase/supabase-js"));
  env = { SUPABASE_URL: "https://test.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "server-secret", GEMINI_API_KEY: "gemini-secret" };
  global.Deno = { env: { get: k => env[k] }, serve: jest.fn() };
  client = { auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: owner } }, error: null }) },
    rpc: jest.fn().mockResolvedValue({ data: { allowed: true }, error: null }),
    storage: { from: jest.fn().mockReturnValue({ download: jest.fn() }) } };
  createClient.mockReturnValue(client);
  global.fetch = fetchMock = jest.fn();
});
const request = body => new Request("https://test/functions/v1/test", { method: "POST", headers: { Authorization: "Bearer user-token", "Content-Type": "application/json" }, body: JSON.stringify(body) });
afterEach(() => jest.restoreAllMocks());
test("photo rejects forged sessions and never downloads", async () => {
  client.auth.getUser.mockResolvedValue({ data: { user: null }, error: new Error("invalid") });
  const { handleRequest } = require("../analyze-meal/index.ts");
  expect((await handleRequest(request({ image_path: owner + "/photo.jpg" }))).status).toBe(401);
  expect(client.storage.from).not.toHaveBeenCalled();
});
test("photo rejects another user's path before charging AI quota", async () => {
  const { handleRequest } = require("../analyze-meal/index.ts");
  expect((await handleRequest(request({ image_path: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/photo.jpg" }))).status).toBe(403);
  expect(client.rpc).not.toHaveBeenCalled(); expect(fetchMock).not.toHaveBeenCalled();
});
test("nutrition label mode uses a dedicated contract with matching portion and nutrients", async () => {
  client.storage.from.mockReturnValue({ download: jest.fn().mockResolvedValue({ data: new Blob(["photo"], { type: "image/jpeg" }), error: null }) });
  const output = { meal_type_guess: "snack", items: [{ food: "Yogur", grams: 125, unit: "ml", calories: 100, protein: 5, carbs: 15, fat: 2, confidence: 0.9 }] };
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(output) }] } }] })));
  const { handleRequest } = require("../analyze-meal/index.ts");
  const res = await handleRequest(request({ image_path: owner + "/label.jpg", mode: "nutrition_label" }));
  expect(res.status).toBe(200);
  const providerBody = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(providerBody.contents[0].parts[0].text).toContain("Lee la etiqueta nutricional");
  expect((await res.json()).data.items[0].grams).toBe(125);
});
test("nutrition labels with an unknown reference portion are rejected", async () => {
  client.storage.from.mockReturnValue({ download: jest.fn().mockResolvedValue({ data: new Blob(["photo"], { type: "image/jpeg" }), error: null }) });
  const output = { meal_type_guess: "snack", items: [{ food: "Yogur", grams: 0, calories: 100, protein: 5, carbs: 15, fat: 2 }] };
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(output) }] } }] })));
  const { handleRequest } = require("../analyze-meal/index.ts");
  const res = await handleRequest(request({ image_path: owner + "/label.jpg", mode: "nutrition_label" }));
  expect(res.status).toBe(422);
});
test("text handler processes real provider JSON and computes totals", async () => {
  const output = { items: [{ food: "Manzana", grams: 100, calories: 52, protein: 0.3, carbs: 14, fat: 0.2, confidence: 0.9 }], meal_type_guess: "snack", notes: null };
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(output) }] } }] })));
  const { handleRequest } = require("../parse-meal-text/index.ts");
  const res = await handleRequest(request({ text: "Una manzana", client_time_iso: "2026-10-02T12:00:00Z" }));
  expect(res.status).toBe(200);
  const data = (await res.json()).data;
  expect(data.totals.calories).toBe(52);
  expect(data.items[0].unit).toBe("g");
  expect(client.auth.getUser).toHaveBeenCalledWith("user-token");
  expect(client.rpc).toHaveBeenCalledWith("reserve_ai_request", expect.objectContaining({ target_user_id: owner }));
});
test("text handler normalizes beverages to ml when unit is omitted or detected as liquid", async () => {
  const output = {
    items: [
      { food: "Lata de Red Bull", grams: 250, calories: 115, protein: 0, carbs: 28, fat: 0, confidence: 0.95 },
      { food: "Gatorade 1L", grams: 1000, unit: "ml", calories: 240, protein: 0, carbs: 60, fat: 0, confidence: 0.95 },
    ],
    meal_type_guess: "snack",
  };
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(output) }] } }] })));
  const { handleRequest } = require("../parse-meal-text/index.ts");
  const res = await handleRequest(request({ text: "Red bull y gatorade", client_time_iso: "2026-10-02T12:00:00Z" }));
  expect(res.status).toBe(200);
  const data = (await res.json()).data;
  expect(data.items[0].unit).toBe("ml");
  expect(data.items[1].unit).toBe("ml");
});
test("quota storage failure denies requests and does not call AI", async () => {
  client.rpc.mockResolvedValue({ data: null, error: new Error("missing migration") });
  const { handleRequest } = require("../parse-meal-text/index.ts");
  expect((await handleRequest(request({ text: "Una manzana" }))).status).toBe(503);
  expect(fetchMock).not.toHaveBeenCalled();
});
test("provider error details and keys are not returned to the client", async () => {
  jest.useFakeTimers();
  const warning = jest.spyOn(console, "warn").mockImplementation(() => {});
  try {
    fetchMock.mockResolvedValue(new Response("private upstream error gemini-secret", { status: 500 }));
    const { handleRequest } = require("../parse-meal-text/index.ts");
    const pending = handleRequest(request({ text: "Una manzana" }));
    await jest.advanceTimersByTimeAsync(1500);
    const res = await pending;
    expect(res.status).toBe(503); expect(await res.text()).not.toContain("gemini-secret");
    expect(JSON.stringify(warning.mock.calls)).not.toContain("gemini-secret");
  } finally { jest.useRealTimers(); warning.mockRestore(); }
});
test("temporary provider failure retries without charging user quota twice", async () => {
  jest.useFakeTimers();
  const warning = jest.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const output = { meal_type_guess: "snack", items: [{ food: "Manzana", grams: 100, calories: 52, protein: 0.3, carbs: 14, fat: 0.2 }] };
    fetchMock.mockResolvedValueOnce(new Response("busy", { status: 503 })).mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(output) }] } }] })));
    const { handleRequest } = require("../parse-meal-text/index.ts");
    const pending = handleRequest(request({ text: "Una manzana" }));
    await jest.advanceTimersByTimeAsync(500);
    expect((await pending).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(client.rpc).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); warning.mockRestore(); }
});
test("missing session rejects before reading the request; wrong HTTP method rejected", async () => {
  const { handleRequest } = require("../parse-meal-text/index.ts");
  expect((await handleRequest(new Request("https://test", { method: "POST", body: "{}" }))).status).toBe(401);
  expect((await handleRequest(new Request("https://test"))).status).toBe(405);
});

test("parse-meal-text includes dietary note without extra RPC quota calls and helper degrades gracefully", async () => {
  const { formatCompactDietaryNote, loadUserDietaryPreferencesBestEffort } = require("../_shared/dietaryPreferences.ts");
  const failingClient = {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => { throw new Error("db unavailable"); } }) }) }),
  };
  await expect(loadUserDietaryPreferencesBestEffort(failingClient, "u1")).resolves.toBeNull();
  const longNote = formatCompactDietaryNote({
    restrictions: ["lactose_intolerance", "celiac_gluten", "vegan"],
    customAllergies: Array.from({ length: 15 }, (_, i) => `ingrediente_muy_largo_${i}`),
  });
  expect(longNote.length).toBeLessThanOrEqual(220);

  const prevFrom = client.from;
  try {
    client.from = () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { dietary_restrictions: ["lactose_intolerance"], custom_allergies: ["huevo"] },
            error: null,
          }),
        }),
      }),
    });
    const output = { meal_type_guess: "desayuno", items: [{ food: "Café con leche", grams: 200, unit: "ml", calories: 90, protein: 4, carbs: 8, fat: 4 }] };
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(output) }] } }] })));
    const { handleRequest } = require("../parse-meal-text/index.ts");
    const res = await handleRequest(request({ text: "Desayuné café con leche" }));
    expect(res.status).toBe(200);
    expect(client.rpc).toHaveBeenCalledTimes(1);
    const bodyText = String(fetchMock.mock.calls[0][1].body);
    expect(bodyText).toContain("Restricciones: Sin lactosa. Alergias/evitar: huevo");
  } finally {
    if (prevFrom === undefined) delete client.from;
    else client.from = prevFrom;
  }
});

test("nutrition-coach ephemeral mode keeps dietary restrictions without reading/writing coach_messages", async () => {
  const insertedTables = [];
  const queriedTables = [];
  const createChain = (table) => {
    queriedTables.push(table);
    const resolved =
      table === "profiles"
        ? {
            data: {
              objective: "maintain",
              current_weight_kg: 76,
              height_cm: 178,
              dietary_restrictions: ["lactose_intolerance"],
              custom_allergies: ["camarón"],
            },
            error: null,
          }
        : table === "goals"
          ? { data: { calories: 2200, protein_g: 150, carbs_g: 230, fat_g: 70 }, error: null }
          : { data: [], error: null };
    const chain = {
      select: () => chain,
      eq: () => chain,
      gte: () => chain,
      lt: () => chain,
      order: () => chain,
      limit: () => chain,
      returns: () => chain,
      abortSignal: () => chain,
      single: async () => resolved,
      maybeSingle: async () => (Array.isArray(resolved.data) ? { data: null, error: null } : resolved),
      insert: async () => {
        insertedTables.push(table);
        return { error: null };
      },
      then: (resolve) => resolve(resolved),
    };
    return chain;
  };

  const prevFrom = client.from;
  try {
    client.from = jest.fn((table) => createChain(table));
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Opción 1: Reineta a la plancha." }] } }] }))
    );
    const { handleRequest } = require("../nutrition-coach/index.ts");
    const res = await handleRequest(
      request({
        message: "Elige la mejor opción del menú: 1) Reineta 2) Lasaña",
        request_id: "11111111-1111-4111-8111-111111111111",
        ephemeral: true,
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.reply).toContain("Reineta");
    expect(body.meta.ephemeral).toBe(true);
    expect(queriedTables).not.toContain("coach_messages");
    expect(insertedTables).not.toContain("coach_messages");
    const providerBody = String(fetchMock.mock.calls[0][1].body);
    expect(providerBody).toContain("camarón");
    expect(client.rpc).toHaveBeenCalledWith("reserve_ai_request", expect.objectContaining({ target_user_id: owner }));
    expect(client.rpc).not.toHaveBeenCalledWith("begin_coach_request", expect.anything());
    expect(client.rpc).not.toHaveBeenCalledWith("finish_coach_request", expect.anything());
  } finally {
    if (prevFrom === undefined) delete client.from;
    else client.from = prevFrom;
  }
});
