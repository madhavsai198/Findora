import crypto from 'crypto';

/**
 * In-process PostgREST-compatible query test adapter used ONLY inside Vitest tests
 * when RUN_LIVE_SUPABASE_TESTS is not set (e.g., before schema.sql is applied).
 */
export function createSupabaseTestAdapter() {
  const store = {
    campuses: [
      {
        id: '00000000-0000-4000-8000-000000000001',
        code: 'NIAT',
        name: 'NIAT',
        full_name: 'NIAT Campus',
        domain: '',
        allow_cross_event_matching: false,
        is_active: true,
        is_default: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
    users: [],
    revoked_tokens: [],
    events: [],
    event_locations: [],
    belongings: [],
    lost_reports: [],
    found_reports: [],
    matches: [],
    verifications: [],
    notifications: [],
    recoveries: [],
    agent_executions: [],
    audit_logs: [],
    duplicate_report_groups: [],
    item_ai_profiles: [],
  };

  let simulatedError = null;

  function applyDefaults(table, row) {
    const now = new Date().toISOString();
    const base = {
      id: row.id || crypto.randomUUID(),
      created_at: row.created_at || now,
      updated_at: row.updated_at || now,
      ...row,
    };

    if (table === 'users') {
      return {
        role: 'USER',
        status: 'ACTIVE',
        campus_zone: '',
        phone_masked: '',
        token_version: 0,
        trust_metrics: { itemsRecovered: 0, itemsReturned: 0, falseClaimStrikes: 0 },
        ...base,
      };
    }
    if (table === 'belongings') {
      return {
        brand: '',
        model: '',
        additional_info: '',
        images: [],
        private_serial_last4: '',
        private_serial_hash: '',
        private_hidden_marks: '',
        status: 'REGISTERED_SAFE',
        active_lost_report_id: null,
        ...base,
      };
    }
    if (table === 'lost_reports') {
      return {
        brand: '',
        images: [],
        location_zone: '',
        private_proof_note: '',
        status: 'OPEN',
        investigation_status: 'PENDING_AI',
        ...base,
      };
    }
    if (table === 'found_reports') {
      return {
        brand: '',
        primary_color: '',
        additional_observations: '',
        images: [],
        location_zone: '',
        custody_type: 'WITH_FINDER',
        custody_location: '',
        finder_private_clue: '',
        available_for_future_matching: true,
        status: 'OPEN',
        ...base,
      };
    }
    if (table === 'matches') {
      return {
        explanation: [],
        ambiguity_group_size: 1,
        status: 'PENDING_REVIEW',
        ...base,
      };
    }
    if (table === 'verifications') {
      return {
        attempt_number: 1,
        challenges: [],
        secondary_proof_note: '',
        verdict: 'PENDING_ANSWERS',
        never_image_only_checked: true,
        reviewed_by: 'UNREVIEWED',
        dispute_reason: '',
        admin_notes: '',
        ...base,
      };
    }
    if (table === 'recoveries') {
      return {
        suggested_locations: [],
        messages: [],
        status: 'PROPOSED',
        ...base,
      };
    }
    return base;
  }

  class QueryBuilder {
    constructor(table) {
      this.table = table;
      this.action = 'select';
      this.filters = [];
      this.orExpr = null;
      this.orderBy = null;
      this.rangeBounds = null;
      this.limitCount = null;
      this.countMode = null;
      this.headOnly = false;
      this.payload = null;
      this.expectSingle = false;
      this.expectMaybeSingle = false;
    }

    select(_cols = '*', opts = {}) {
      if (opts.count) this.countMode = opts.count;
      if (opts.head) this.headOnly = true;
      return this;
    }

    insert(rows) {
      this.action = 'insert';
      this.payload = Array.isArray(rows) ? rows : [rows];
      return this;
    }

    upsert(rows, opts = {}) {
      this.action = 'upsert';
      this.payload = Array.isArray(rows) ? rows : [rows];
      this.onConflict = opts.onConflict || 'id';
      return this;
    }

    update(patch) {
      this.action = 'update';
      this.payload = patch;
      return this;
    }

    delete() {
      this.action = 'delete';
      return this;
    }

    eq(col, val) {
      this.filters.push((r) => r[col] === val);
      return this;
    }

    in(col, vals) {
      this.filters.push((r) => vals.includes(r[col]));
      return this;
    }

    contains(col, jsonStr) {
      const target = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
      this.filters.push((r) => {
        const arr = r[col] || [];
        return target.every((t) =>
          arr.some((item) => Object.entries(t).every(([k, v]) => item[k] === v))
        );
      });
      return this;
    }

    or(expr) {
      this.orExpr = expr;
      return this;
    }

    is(col, val) {
      this.filters.push((r) => r[col] === val);
      return this;
    }

    order(col, { ascending = true } = {}) {
      this.orderBy = { col, ascending };
      return this;
    }

    range(from, to) {
      this.rangeBounds = [from, to];
      return this;
    }

    limit(n) {
      this.limitCount = n;
      return this;
    }

    single() {
      this.expectSingle = true;
      return this;
    }

    maybeSingle() {
      this.expectMaybeSingle = true;
      return this;
    }

    matches(row) {
      if (!this.filters.every((fn) => fn(row))) return false;
      if (this.orExpr) {
        const parts = this.orExpr.split(',');
        return parts.some((p) => {
          const [col, op, val] = p.split('.');
          if (op === 'eq') return String(row[col]) === val;
          if (op === 'is' && val === 'null') return row[col] === null || row[col] === undefined;
          return false;
        });
      }
      return true;
    }

    async execute() {
      if (simulatedError) {
        return { data: null, count: null, error: simulatedError };
      }

      const rows = store[this.table];

      if (this.action === 'insert') {
        const inserted = this.payload.map((p) => applyDefaults(this.table, p));
        if (this.table === 'users') {
          for (const row of inserted) {
            if (rows.some((r) => r.email === row.email)) {
              return { data: null, error: { code: '23505', message: 'duplicate key value' } };
            }
          }
        }
        rows.push(...inserted);
        return this.formatResult(inserted);
      }

      if (this.action === 'upsert') {
        const out = [];
        for (const p of this.payload) {
          const idx = rows.findIndex((r) => r[this.onConflict] === p[this.onConflict]);
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...p, updated_at: new Date().toISOString() };
            out.push(rows[idx]);
          } else {
            const rec = applyDefaults(this.table, p);
            rows.push(rec);
            out.push(rec);
          }
        }
        return this.formatResult(out);
      }

      if (this.action === 'update') {
        const matched = [];
        for (let i = 0; i < rows.length; i += 1) {
          if (this.matches(rows[i])) {
            rows[i] = { ...rows[i], ...this.payload, updated_at: new Date().toISOString() };
            matched.push(rows[i]);
          }
        }
        return this.formatResult(matched);
      }

      if (this.action === 'delete') {
        const kept = [];
        const deleted = [];
        for (const r of rows) {
          if (this.matches(r)) deleted.push(r);
          else kept.push(r);
        }
        store[this.table] = kept;
        return this.formatResult(deleted);
      }

      let matched = rows.filter((r) => this.matches(r));
      const totalCount = matched.length;

      if (this.orderBy) {
        const { col, ascending } = this.orderBy;
        matched = [...matched].sort((a, b) => {
          if (a[col] === b[col]) return 0;
          return ascending ? (a[col] > b[col] ? 1 : -1) : a[col] < b[col] ? 1 : -1;
        });
      }

      if (this.rangeBounds) {
        matched = matched.slice(this.rangeBounds[0], this.rangeBounds[1] + 1);
      } else if (this.limitCount !== null) {
        matched = matched.slice(0, this.limitCount);
      }

      if (this.headOnly) {
        return { data: null, count: totalCount, error: null };
      }

      return this.formatResult(matched, totalCount);
    }

    formatResult(data, totalCount = data.length) {
      if (this.expectSingle) {
        if (!data[0]) {
          return { data: null, error: { code: 'PGRST116', message: 'No rows found' } };
        }
        return { data: data[0], count: totalCount, error: null };
      }
      if (this.expectMaybeSingle) {
        return { data: data[0] || null, count: totalCount, error: null };
      }
      return { data, count: totalCount, error: null };
    }

    then(resolve, reject) {
      return this.execute().then(resolve, reject);
    }
  }

  return {
    from(table) {
      return new QueryBuilder(table);
    },
    __reset() {
      Object.keys(store).forEach((k) => {
        if (k === 'campuses') {
          store.campuses = [
            {
              id: '00000000-0000-4000-8000-000000000001',
              code: 'NIAT',
              name: 'NIAT',
              full_name: 'NIAT Campus',
              domain: '',
              is_active: true,
              is_default: true,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ];
        } else {
          store[k] = [];
        }
      });
      simulatedError = null;
    },
    __setSimulatedError(err) {
      simulatedError = err;
    },
    __insertDirect(table, row) {
      const rec = applyDefaults(table, row);
      store[table].push(rec);
      return rec;
    },
  };
}
