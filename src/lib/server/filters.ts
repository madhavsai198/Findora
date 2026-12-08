export function applyReportFilters(
  rows: Record<string, any>[] = [],
  searchParams: URLSearchParams,
  timeField = 'lost_at_start'
) {
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  const color = (searchParams.get('color') || '').trim().toLowerCase();
  const brand = (searchParams.get('brand') || '').trim().toLowerCase();
  const location = (searchParams.get('location') || '').trim().toLowerCase();
  const fromRaw = searchParams.get('fromDate');
  const toRaw = searchParams.get('toDate');
  const fromDate = fromRaw ? new Date(fromRaw) : null;
  const toDate = toRaw ? new Date(toRaw) : null;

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
