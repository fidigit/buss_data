const durations = {
  app_init_duration_ms: 'appInitDurationMs',
  entry_duration_ms: 'entryDurationMs',
  total_duration_ms: 'totalDurationMs',
  cashier_duration_ms: 'cashierDurationMs',
  direct_asset_duration_ms: 'directAssetDurationMs',
  plane_duration_ms: 'planeDurationMs',
  stereo_duration_ms: 'stereoDurationMs'
};

export function parseCashierCsv(text) {
  // Read complete CSV records, including escaped quotes and embedded newlines.
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const cell = /(?:"((?:[^"]|"")*)"|([^",\n]*))(,|\n|$)/gy;
  let columns, row = [], line = 1, recordLine = 1;
  const samples = [];
  while (cell.lastIndex < source.length) {
    const match = cell.exec(source);
    if (!match) throw new Error('第 ' + line + ' 行的 CSV 引号格式有误');
    row.push((match[1]?.replace(/""/g, '"') ?? match[2]).trim());
    line += (match[0].match(/\n/g) ?? []).length;
    if (match[3] === ',' && cell.lastIndex < source.length) continue;
    if (match[3] === ',') row.push('');
    if (row.some(Boolean)) {
      if (!columns) {
        columns = row;
        while (columns.at(-1) === '') columns.pop();
        for (const key of ['date', ...Object.keys(durations), 'render_mode']) {
          if (columns.indexOf(key) < 0) throw new Error('缺少列 ' + key);
          if (columns.indexOf(key) !== columns.lastIndexOf(key)) throw new Error('列名重复：' + key);
        }
      } else {
        const fail = reason => { throw new Error('第 ' + recordLine + ' 行：' + reason); };
        while (row.length > columns.length && row.at(-1) === '') row.pop();
        // Some legacy exports leave commas inside the user-agent field unquoted.
        const uaIndex = columns.indexOf('ua');
        if (row.length > columns.length && uaIndex >= 0) row.splice(uaIndex, row.length - columns.length + 1, '');
        if (row.length !== columns.length) fail('列数与表头不一致');
        const read = key => row[columns.indexOf(key)];
        const date = read('date').replace(/^(\d{4})-(\d{1,2})-(\d{1,2})$/, (_,y,m,d) => [y,m.padStart(2,'0'),d.padStart(2,'0')].join('-')).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
        const parsed = new Date(date + 'T00:00:00Z');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) fail('date 日期无效');
        const renderMode = read('render_mode');
        if (!['directAsset', 'plane', 'stereo'].includes(renderMode)) fail('render_mode 场景无效');
        const rawTime = read('time');
        const rawUser = read('user_id');
        const time = /^\d{10}$/.test(rawTime) ? Number(rawTime) : null;
        const userId = rawUser == null || /^(?:null|\\N)?$/i.test(rawUser) ? null : rawUser;
        const uid = read('act_uid');
        const actUid = !uid || /^(?:null|\\N)$/i.test(uid) ? null : uid;
        const sample = { date, renderMode, time, userId, actUid, hasUserColumn: rawUser !== undefined };
        for (const [column, key] of Object.entries(durations)) {
          const raw = read(column);
          const value = /^(?:null|\\N)?$/i.test(raw) ? null : Number(raw);
          if (value !== null && (!Number.isFinite(value) || value < 0)) fail(column + ' 需要非负数或空值');
          sample[key] = value;
        }
        samples.push(sample);
      }
    }
    row = [];
    recordLine = line;
  }
  if (!samples.length) throw new Error('文件没有数据行');
  return samples;
}



