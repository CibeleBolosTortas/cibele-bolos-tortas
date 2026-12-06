/*
 * Cliente Supabase enxuto para o site da Cibele.
 *
 * Faz só o que o site precisa: login por e-mail/senha, consultas e
 * gravações no banco (PostgREST), RPC e upload de fotos.
 *
 * Vantagem: não depende de CDN nem de uma biblioteca de 200 KB.
 * A segurança continua sendo as políticas de RLS do banco.
 */
(() => {
  "use strict";

  const STORAGE_KEY = "cibele_supabase_session";

  const toError = (payload, status) => ({
    message:
      payload?.msg ||
      payload?.error_description ||
      payload?.message ||
      payload?.error ||
      `HTTP ${status}`,
    code: payload?.code || payload?.error_code || String(status),
    details: payload?.details || null,
    hint: payload?.hint || null,
    status
  });

  const readJson = async (response) => {
    if (response.status === 204) return null;
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  };

  function createClient(url, key) {
    if (!url || !key) throw new Error("URL ou chave do Supabase ausente.");

    const base = String(url).replace(/\/+$/, "");
    const baseHeaders = () => ({
      apikey: key,
      "Content-Type": "application/json"
    });

    let session = loadSession();
    let refreshing = null;
    const listeners = new Set();

    function loadSession() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    }

    function saveSession(data) {
      if (!data?.access_token) return null;
      const next = {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at:
          Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600),
        user: data.user || session?.user || null
      };
      session = next;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* armazenamento indisponível */
      }
      return next;
    }

    function clearSession() {
      session = null;
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* armazenamento indisponível */
      }
    }

    function emit(event, value) {
      listeners.forEach((callback) => {
        try {
          callback(event, value);
        } catch (error) {
          console.error(error);
        }
      });
    }

    async function refreshSession() {
      if (refreshing) return refreshing;
      if (!session?.refresh_token) return null;

      refreshing = (async () => {
        const response = await fetch(
          `${base}/auth/v1/token?grant_type=refresh_token`,
          {
            method: "POST",
            headers: baseHeaders(),
            body: JSON.stringify({ refresh_token: session.refresh_token })
          }
        );
        const data = await readJson(response);

        if (!response.ok) {
          clearSession();
          emit("SIGNED_OUT", null);
          return null;
        }

        const next = saveSession(data);
        emit("TOKEN_REFRESHED", next);
        return next;
      })();

      try {
        return await refreshing;
      } finally {
        refreshing = null;
      }
    }

    async function getValidSession() {
      if (!session) return null;
      if (
        session.expires_at &&
        Number(session.expires_at) - 30 < Date.now() / 1000
      ) {
        return refreshSession();
      }
      return session;
    }

    async function authFetch(path, options = {}) {
      const current = await getValidSession();
      const headers = {
        ...baseHeaders(),
        ...(options.headers || {})
      };
      if (current?.access_token) {
        headers.Authorization = `Bearer ${current.access_token}`;
      }
      return fetch(`${base}${path}`, { ...options, headers });
    }

    /* ---------- Banco de dados ---------- */

    function from(table) {
      const state = {
        table,
        method: "GET",
        params: new URLSearchParams(),
        body: null,
        prefer: null,
        accept: null
      };

      const builder = {
        select(columns = "*") {
          if (state.method !== "POST") {
            state.params.set("select", columns);
          }
          return builder;
        },
        eq(column, value) {
          state.params.append(column, `eq.${value}`);
          return builder;
        },
        neq(column, value) {
          state.params.append(column, `neq.${value}`);
          return builder;
        },
        order(column, options = {}) {
          state.params.append(
            "order",
            `${column}.${options.ascending === false ? "desc" : "asc"}`
          );
          return builder;
        },
        limit(value) {
          state.params.set("limit", String(value));
          return builder;
        },
        update(payload) {
          state.method = "PATCH";
          state.body = payload;
          state.prefer = "return=representation";
          return builder;
        },
        insert(payload) {
          state.method = "POST";
          state.body = payload;
          state.prefer = "return=representation";
          return builder;
        },
        delete() {
          state.method = "DELETE";
          state.prefer = "return=representation";
          return builder;
        },
        single() {
          state.accept = "application/vnd.pgrst.object+json";
          return builder;
        },
        async run() {
          const query = state.params.toString();
          const path = `/rest/v1/${state.table}${query ? `?${query}` : ""}`;
          const headers = {};
          if (state.prefer) headers.Prefer = state.prefer;
          if (state.accept) headers.Accept = state.accept;

          const response = await authFetch(path, {
            method: state.method,
            headers,
            body: state.body ? JSON.stringify(state.body) : undefined
          });
          const data = await readJson(response);

          if (!response.ok) {
            return { data: null, error: toError(data, response.status) };
          }
          return { data, error: null };
        },
        then(resolve, reject) {
          return builder.run().then(resolve, reject);
        },
        catch(reject) {
          return builder.run().catch(reject);
        }
      };

      return builder;
    }

    async function rpc(fn, args = {}) {
      const response = await authFetch(`/rest/v1/rpc/${fn}`, {
        method: "POST",
        body: JSON.stringify(args)
      });
      const data = await readJson(response);

      if (!response.ok) {
        return { data: null, error: toError(data, response.status) };
      }
      return { data, error: null };
    }

    /* ---------- Autenticação ---------- */

    const auth = {
      async signInWithPassword({ email, password }) {
        const response = await fetch(
          `${base}/auth/v1/token?grant_type=password`,
          {
            method: "POST",
            headers: baseHeaders(),
            body: JSON.stringify({ email, password })
          }
        );
        const data = await readJson(response);

        if (!response.ok) {
          return {
            data: { user: null, session: null },
            error: toError(data, response.status)
          };
        }

        const next = saveSession(data);
        emit("SIGNED_IN", next);
        return {
          data: { user: next?.user || null, session: next },
          error: null
        };
      },

      async getSession() {
        const current = await getValidSession();
        return { data: { session: current }, error: null };
      },

      async signOut() {
        try {
          await authFetch("/auth/v1/logout", { method: "POST" });
        } catch {
          /* encerra a sessão local mesmo se a rede falhar */
        }
        clearSession();
        emit("SIGNED_OUT", null);
        return { error: null };
      },

      onAuthStateChange(callback) {
        listeners.add(callback);
        return {
          data: {
            subscription: {
              unsubscribe() {
                listeners.delete(callback);
              }
            }
          }
        };
      }
    };

    /* ---------- Fotos ---------- */

    const storage = {
      from(bucket) {
        return {
          async upload(path, file, options = {}) {
            const current = await getValidSession();
            const headers = {
              apikey: key,
              "Content-Type": file.type || "application/octet-stream",
              "cache-control": options.cacheControl
                ? `max-age=${options.cacheControl}`
                : "max-age=3600",
              "x-upsert": options.upsert ? "true" : "false"
            };
            if (current?.access_token) {
              headers.Authorization = `Bearer ${current.access_token}`;
            }

            const response = await fetch(
              `${base}/storage/v1/object/${bucket}/${path}`,
              { method: "POST", headers, body: file }
            );
            const data = await readJson(response);

            if (!response.ok) {
              return { data: null, error: toError(data, response.status) };
            }
            return { data, error: null };
          },

          getPublicUrl(path) {
            return {
              data: {
                publicUrl: `${base}/storage/v1/object/public/${bucket}/${path}`
              }
            };
          }
        };
      }
    };

    return { auth, from, rpc, storage };
  }

  window.supabase = { createClient };
})();
