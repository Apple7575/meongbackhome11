const API_URL = 'https://apis.data.go.kr/1543061/abandonmentPublicSrvc/abandonmentPublic';
let cache = { expires: 0, value: null };

const first = (...values) => values.find(value => value !== undefined && value !== null && String(value).trim() !== '') || '';
const toHttps = value => String(value || '').replace(/^http:\/\//i, 'https://');

function normalize(item) {
  return {
    id: first(item.desertionNo, item.noticeNo, item.animalSeq),
    name: '보호 중인 강아지',
    image: toHttps(first(item.popfile, item.filename)),
    breed: first(item.kindCd, item.species, '견종 미상').replace(/^\[개\]\s*/, ''),
    sex: first(item.sexCd, '성별 미상'),
    age: first(item.age, '나이 미상'),
    color: first(item.colorCd, '색상 미상'),
    weight: first(item.weight),
    foundPlace: first(item.happenPlace, item.foundPlace, '발견 장소 미상'),
    foundDate: first(item.happenDt, item.rescueDate, item.noticeSdt),
    status: first(item.processState, '보호 중'),
    shelter: first(item.careNm, item.careAddr, '보호소 정보 확인 중'),
    shelterAddress: first(item.careAddr),
    shelterTel: first(item.careTel, item.officetel),
    sourceUrl: 'https://www.animal.go.kr',
  };
}

async function load({ apiKey, limit = 8, uprCd = '', orgCd = '' } = {}) {
  if (!apiKey) return { configured: false, items: [], updatedAt: null };
  const params = new URLSearchParams({
    serviceKey: apiKey,
    pageNo: '1',
    numOfRows: String(Math.min(Math.max(Number(limit) || 8, 1), 20)),
    _type: 'json',
    upkind: '417000',
    state: 'notice',
  });
  if (uprCd) params.set('upr_cd', uprCd);
  if (orgCd) params.set('org_cd', orgCd);
  const response = await fetch(`${API_URL}?${params}`, { signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error(`shelter API HTTP ${response.status}`);
  const payload = await response.json();
  const raw = payload?.response?.body?.items?.item || [];
  const items = (Array.isArray(raw) ? raw : [raw]).map(normalize).filter(item => item.id);
  return { configured: true, items, updatedAt: new Date().toISOString() };
}

export function installShelterAnimals(app) {
  app.get('/api/shelter-animals', async (req, res) => {
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=900');
    try {
      const now = Date.now();
      if (cache.value && cache.expires > now) return res.json(cache.value);
      const value = await load({
        apiKey: process.env.ANIMAL_PUBLIC_API_KEY,
        limit: req.query.limit,
        uprCd: req.query.uprCd,
        orgCd: req.query.orgCd,
      });
      cache = { value, expires: now + 5 * 60 * 1000 };
      res.json(value);
    } catch (error) {
      console.error('Shelter API unavailable', { code: error?.message?.startsWith('shelter API HTTP') ? error.message : 'UPSTREAM_ERROR' });
      res.status(200).json({ configured: true, items: [], updatedAt: null, unavailable: true });
    }
  });
}
