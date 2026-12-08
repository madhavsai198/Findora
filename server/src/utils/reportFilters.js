/**
 * Shared search & multi-attribute filtering helper for Lost and Found reports.
 */
export function applyReportFilters(rows = [], query = {}, timeField = 'lost_at_start') {
  const q = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';
  const color = typeof query.color === 'string' ? query.color.trim().toLowerCase() : '';
  const brand = typeof query.brand === 'string' ? query.brand.trim().toLowerCase() : '';
  const location = typeof query.location === 'string' ? query.location.trim().toLowerCase() : '';
  const fromDate = query.fromDate ? new Date(String(query.fromDate)) : null;
  const toDate = query.toDate ? new Date(String(query.toDate)) : null;

  return rows.filter((r) => {
    if (q) {
      const hay = `${r.title} ${r.description} ${r.brand} ${r.primary_color} ${r.location_label} ${
        r.distinctive_features || r.additional_observations || ''
      }`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (color && !(r.primary_color || '').toLowerCase().includes(color)) {
      return false;
    }

    if (brand && !(r.brand || '').toLowerCase().includes(brand)) {
      return false;
    }

    if (location) {
      const locHay = `${r.location_label || ''} ${r.location_zone || ''}`.toLowerCase();
      if (!locHay.includes(location)) return false;
    }

    const rawTime = r[timeField];
    if (rawTime) {
      const dt = new Date(rawTime);
      if (fromDate && !Number.isNaN(fromDate.getTime()) && dt < fromDate) return false;
      if (toDate && !Number.isNaN(toDate.getTime()) && dt > toDate) return false;
    }

    return true;
  });
}
