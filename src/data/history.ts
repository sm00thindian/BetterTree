// Curated historical context shown alongside ancestors' lives. Bundled with the
// app (no network). Regions match Place.country values, plus "World".
// Keep entries short, factual and dated to the year.

export type HistoryCategory = 'war' | 'epidemic' | 'politics' | 'migration' | 'economy' | 'technology' | 'culture'

export interface HistoryEvent {
  year: number
  endYear?: number
  title: string
  regions: string[]
  category: HistoryCategory
  blurb: string
  /**
   * Shown only to people connected to these peoples (see heritageConnections):
   * a name fragment such as 'chippewa', or 'indigenous' for any Indigenous
   * connection. Never shown by country alone.
   */
  peoples?: string[]
}

// Name fragments of the nations an entry belongs to, as records and families write them
const ANISHINAABE = ['anishinaabe', 'ojibw', 'chippewa', 'odawa', 'ottawa', 'potawatomi', 'pottawatomie', 'saulteaux', 'mississauga']
const WENDAT = ['wendat', 'huron', 'wyandot']
const METIS = ['métis', 'metis']
const FIVE_TRIBES = ['cherokee', 'creek', 'muscogee', 'choctaw', 'chickasaw', 'seminole']
const ALL = ['indigenous']

export const HISTORY: HistoryEvent[] = [
  { year: 1608, title: 'Québec City founded', regions: ['Canada', 'France'], category: 'migration', blurb: 'Samuel de Champlain establishes the first permanent settlement of New France.' },
  { year: 1618, endYear: 1648, title: 'Thirty Years’ War', regions: ['Germany', 'Czechia', 'France', 'Sweden', 'Austria'], category: 'war', blurb: 'One of Europe’s most destructive wars devastates the German lands.' },
  { year: 1620, title: 'Mayflower lands at Plymouth', regions: ['United States', 'United Kingdom'], category: 'migration', blurb: 'English Pilgrims found Plymouth Colony in New England.' },
  { year: 1642, title: 'Montréal (Ville-Marie) founded', regions: ['Canada', 'France'], category: 'migration', blurb: 'Paul de Chomedey de Maisonneuve founds Ville-Marie on the island of Montréal.' },
  { year: 1663, endYear: 1673, title: 'The Filles du Roi', regions: ['Canada', 'France'], category: 'migration', blurb: 'About 800 young women emigrate to New France under royal sponsorship. Many French-Canadian lines descend from them.' },
  { year: 1665, title: 'Carignan-Salières Regiment arrives', regions: ['Canada', 'France'], category: 'war', blurb: 'About 1,200 French soldiers arrive in New France. Hundreds stay on as settlers.' },
  { year: 1668, title: 'Sault Ste. Marie mission established', regions: ['Canada', 'United States'], category: 'culture', blurb: 'Jesuit Jacques Marquette founds a mission at the rapids of the St. Marys River.' },
  { year: 1685, title: 'Revocation of the Edict of Nantes', regions: ['France', 'Germany', 'Netherlands', 'United Kingdom'], category: 'politics', blurb: 'Persecution drives tens of thousands of Huguenots out of France.' },
  { year: 1701, title: 'Detroit founded', regions: ['United States', 'Canada', 'France'], category: 'migration', blurb: 'Antoine de la Mothe Cadillac establishes Fort Pontchartrain du Détroit.' },
  { year: 1755, endYear: 1764, title: 'Expulsion of the Acadians', regions: ['Canada', 'United States', 'France'], category: 'migration', blurb: 'British authorities deport about 11,000 Acadians from the Maritimes.' },
  { year: 1756, endYear: 1763, title: 'Seven Years’ War', regions: ['World', 'Canada', 'United States', 'France', 'United Kingdom', 'Germany'], category: 'war', blurb: 'A global conflict. In North America it is known as the French and Indian War.' },
  { year: 1759, title: 'Battle of the Plains of Abraham', regions: ['Canada', 'France', 'United Kingdom'], category: 'war', blurb: 'British forces take Québec, sealing the fate of New France.' },
  { year: 1763, title: 'Treaty of Paris (1763)', regions: ['Canada', 'France', 'United Kingdom', 'United States'], category: 'politics', blurb: 'France cedes New France to Britain.' },
  { year: 1775, endYear: 1783, title: 'American Revolutionary War', regions: ['United States', 'United Kingdom', 'Canada', 'France'], category: 'war', blurb: 'Thirteen colonies win independence. Loyalists resettle in Canada.' },
  { year: 1789, endYear: 1799, title: 'French Revolution', regions: ['France'], category: 'politics', blurb: 'The monarchy falls and civil registration is secularized (1792).' },
  { year: 1791, title: 'Upper and Lower Canada created', regions: ['Canada'], category: 'politics', blurb: 'The Constitutional Act splits the Province of Quebec in two.' },
  { year: 1803, endYear: 1815, title: 'Napoleonic Wars', regions: ['France', 'Germany', 'United Kingdom', 'Italy', 'Spain', 'Austria', 'Russia', 'Netherlands', 'Belgium', 'Poland'], category: 'war', blurb: 'Mass conscription reshapes European families.' },
  { year: 1812, endYear: 1815, title: 'War of 1812', regions: ['United States', 'Canada', 'United Kingdom'], category: 'war', blurb: 'Fighting along the Great Lakes border, including at Sault Ste. Marie and Mackinac.' },
  { year: 1816, title: 'The “Year Without a Summer”', regions: ['World'], category: 'economy', blurb: 'The Tambora eruption causes crop failures across Europe and North America.' },
  { year: 1825, title: 'Erie Canal opens', regions: ['United States'], category: 'technology', blurb: 'Opens the Great Lakes region to mass settlement.' },
  { year: 1832, title: 'Cholera pandemic reaches North America', regions: ['Canada', 'United States', 'United Kingdom', 'France'], category: 'epidemic', blurb: 'Cholera arrives via Québec and kills thousands in port cities.' },
  { year: 1837, endYear: 1838, title: 'Rebellions in Upper and Lower Canada', regions: ['Canada'], category: 'politics', blurb: 'Armed uprisings for responsible government are suppressed.' },
  { year: 1837, title: 'Michigan becomes a state', regions: ['United States'], category: 'politics', blurb: 'Michigan enters the Union as the 26th state.' },
  { year: 1840, title: 'Province of Canada formed', regions: ['Canada'], category: 'politics', blurb: 'The Act of Union merges Upper and Lower Canada.' },
  { year: 1845, endYear: 1852, title: 'Great Famine (Ireland)', regions: ['Ireland', 'United Kingdom', 'Canada', 'United States'], category: 'migration', blurb: 'About a million die and a million or more emigrate, many to Canada and the US.' },
  { year: 1846, title: 'Iowa becomes a state', regions: ['United States'], category: 'politics', blurb: 'Iowa joins the Union as the 29th state.' },
  { year: 1847, title: 'Typhus epidemic among emigrants', regions: ['Canada', 'Ireland'], category: 'epidemic', blurb: 'Thousands die at the Grosse-Île quarantine station and in Canadian ports.' },
  { year: 1848, title: 'Revolutions of 1848', regions: ['Germany', 'France', 'Austria', 'Hungary', 'Italy', 'Czechia', 'Poland'], category: 'politics', blurb: 'Revolutionary waves across Europe. Many “Forty-Eighters” emigrate to America.' },
  { year: 1849, title: 'California Gold Rush peaks', regions: ['United States'], category: 'migration', blurb: 'About 300,000 people rush to California.' },
  { year: 1855, title: 'Soo Locks open', regions: ['United States', 'Canada'], category: 'technology', blurb: 'The State Lock at Sault Ste. Marie links Lake Superior to the lower Great Lakes.' },
  { year: 1861, endYear: 1865, title: 'American Civil War', regions: ['United States'], category: 'war', blurb: 'About 2.1 million serve in the Union army. Roughly 620,000–750,000 die.' },
  { year: 1862, title: 'Homestead Act', regions: ['United States'], category: 'migration', blurb: 'Gives 160 acres of public land to settlers, which drives westward migration.' },
  { year: 1867, title: 'Canadian Confederation', regions: ['Canada'], category: 'politics', blurb: 'Ontario, Quebec, Nova Scotia and New Brunswick form the Dominion of Canada.' },
  { year: 1869, title: 'First transcontinental railroad', regions: ['United States'], category: 'technology', blurb: 'Coast-to-coast rail travel becomes possible.' },
  { year: 1871, title: 'Unification of Germany', regions: ['Germany'], category: 'politics', blurb: 'The German Empire is proclaimed at Versailles.' },
  { year: 1876, title: 'Telephone patented', regions: ['World', 'United States', 'Canada'], category: 'technology', blurb: 'Alexander Graham Bell patents the telephone.' },
  { year: 1885, title: 'Canadian Pacific Railway completed', regions: ['Canada'], category: 'technology', blurb: 'The last spike links Canada coast to coast and opens the West.' },
  { year: 1885, title: 'Montréal smallpox epidemic', regions: ['Canada'], category: 'epidemic', blurb: 'More than 3,000 die, most of them French-Canadian children.' },
  { year: 1892, title: 'Ellis Island opens', regions: ['United States', 'World'], category: 'migration', blurb: 'The main US immigration station until 1954. About 12 million pass through.' },
  { year: 1895, title: 'Canadian Sault Canal opens', regions: ['Canada'], category: 'technology', blurb: 'An all-Canadian lock at Sault Ste. Marie, Ontario.' },
  { year: 1896, endYear: 1899, title: 'Klondike Gold Rush', regions: ['Canada', 'United States'], category: 'migration', blurb: 'About 100,000 prospectors head for the Yukon.' },
  { year: 1903, title: 'First powered flight', regions: ['World', 'United States'], category: 'technology', blurb: 'The Wright brothers fly at Kitty Hawk.' },
  { year: 1908, title: 'Ford Model T', regions: ['United States', 'Canada', 'World'], category: 'technology', blurb: 'The automobile becomes affordable for working families.' },
  { year: 1914, endYear: 1918, title: 'First World War', regions: ['World', 'Canada', 'United States', 'France', 'United Kingdom', 'Germany', 'Belgium', 'Italy', 'Austria', 'Russia'], category: 'war', blurb: 'About 620,000 Canadians and 4.7 million Americans serve. The US joins in 1917.' },
  { year: 1917, title: 'Canadian conscription crisis', regions: ['Canada'], category: 'politics', blurb: 'Conscription divides English and French Canada.' },
  { year: 1918, endYear: 1920, title: '1918 influenza pandemic', regions: ['World'], category: 'epidemic', blurb: 'The “Spanish flu” kills an estimated 50 million worldwide, many of them young adults.' },
  { year: 1920, endYear: 1933, title: 'US Prohibition', regions: ['United States', 'Canada'], category: 'culture', blurb: 'Alcohol is banned in the US. Smuggling flourishes across the Canadian border.' },
  { year: 1920, title: 'Women’s suffrage (19th Amendment)', regions: ['United States'], category: 'politics', blurb: 'American women gain the federal vote. Canada followed in 1918 (federal).' },
  { year: 1929, endYear: 1939, title: 'Great Depression', regions: ['World', 'United States', 'Canada'], category: 'economy', blurb: 'Unemployment reaches about 25%, and families move in search of work.' },
  { year: 1939, endYear: 1945, title: 'Second World War', regions: ['World', 'Canada', 'United States', 'France', 'United Kingdom', 'Germany', 'Poland', 'Italy', 'Netherlands', 'Belgium', 'Russia', 'Philippines'], category: 'war', blurb: 'About 16 million Americans and 1.1 million Canadians serve.' },
  { year: 1944, title: 'D-Day', regions: ['France', 'Canada', 'United States', 'United Kingdom'], category: 'war', blurb: 'Allied landings in Normandy. Canadians land at Juno Beach.' },
  { year: 1946, endYear: 1964, title: 'Baby boom', regions: ['United States', 'Canada'], category: 'culture', blurb: 'Post-war birth rates surge and suburbs grow.' },
  { year: 1950, endYear: 1953, title: 'Korean War', regions: ['United States', 'Canada', 'World'], category: 'war', blurb: 'UN forces, including about 26,000 Canadians, fight in Korea.' },
  { year: 1957, title: 'Mackinac Bridge opens', regions: ['United States'], category: 'technology', blurb: 'Connects Michigan’s Upper and Lower Peninsulas.' },
  { year: 1959, title: 'St. Lawrence Seaway opens', regions: ['Canada', 'United States'], category: 'technology', blurb: 'Ocean ships can reach the Great Lakes.' },
  { year: 1960, endYear: 1966, title: 'Quiet Revolution', regions: ['Canada'], category: 'culture', blurb: 'Quebec rapidly secularizes and modernizes, and Church influence declines.' },
  { year: 1962, title: 'Sault Ste. Marie International Bridge', regions: ['Canada', 'United States'], category: 'technology', blurb: 'The road bridge links the twin Soo cities and replaces the ferries.' },
  { year: 1955, endYear: 1975, title: 'Vietnam War', regions: ['United States', 'World'], category: 'war', blurb: 'About 2.7 million Americans serve in Vietnam.' },
  { year: 1969, title: 'Moon landing', regions: ['World'], category: 'technology', blurb: 'Apollo 11 lands on the Moon.' },
  { year: 1982, title: 'Canadian Charter of Rights', regions: ['Canada'], category: 'politics', blurb: 'The Constitution is patriated with the Charter of Rights and Freedoms.' },
  { year: 1989, title: 'Fall of the Berlin Wall', regions: ['World', 'Germany'], category: 'politics', blurb: 'The end of the Cold War division of Europe begins.' },
  { year: 1995, title: 'Quebec sovereignty referendum', regions: ['Canada'], category: 'politics', blurb: 'Quebec votes 50.6% to 49.4% to remain in Canada.' },
  { year: 2001, title: 'September 11 attacks', regions: ['United States', 'World'], category: 'politics', blurb: 'The attacks reshape border crossings between Canada and the US.' },
  { year: 2008, title: 'Global financial crisis', regions: ['World'], category: 'economy', blurb: 'The worst recession since the 1930s.' },
  { year: 2020, endYear: 2023, title: 'COVID-19 pandemic', regions: ['World'], category: 'epidemic', blurb: 'A global pandemic. The Canada–US border closes to non-essential travel.' },

  // Indigenous history: shown only on lines with an Indigenous connection
  { year: 1763, title: 'Royal Proclamation of 1763', regions: ['Canada', 'United States'], category: 'politics', peoples: ALL, blurb: 'Britain reserves the lands west of the Appalachians for Indigenous nations and says only the Crown may buy them, the basis of later treaties.' },
  { year: 1795, title: 'Treaty of Greenville', regions: ['United States'], category: 'politics', peoples: ALL, blurb: 'After the Northwest Indian War, nations of the Ohio country cede most of present-day Ohio.' },
  { year: 1649, title: 'Dispersal of the Wendat', regions: ['Canada'], category: 'war', peoples: WENDAT, blurb: 'Haudenosaunee attacks destroy the Wendat (Huron) villages of Huronia. The survivors scatter, many to Québec and the upper Great Lakes.' },
  { year: 1650, endYear: 1651, title: 'Wendat refugees reach Québec', regions: ['Canada'], category: 'migration', peoples: WENDAT, blurb: 'About 300 Wendat arrive at Québec with the Jesuits and settle on the Île d’Orléans the next year.' },
  { year: 1697, title: 'Wendat settle at Jeune-Lorette', regions: ['Canada'], category: 'migration', peoples: WENDAT, blurb: 'After several moves around Québec, the Wendat community settles at Jeune-Lorette, today’s Wendake.' },
  { year: 1820, title: 'Treaty of Sault Ste. Marie', regions: ['United States'], category: 'politics', peoples: ANISHINAABE, blurb: 'The Ojibwe cede 16 square miles at the rapids to the United States, keeping their fishing rights there.' },
  { year: 1826, title: 'Treaty of Fond du Lac', regions: ['United States'], category: 'politics', peoples: ANISHINAABE, blurb: 'The Lake Superior Ojibwe grant mineral rights. A schedule grants land to named mixed-blood relatives.' },
  { year: 1830, title: 'Indian Removal Act', regions: ['United States'], category: 'migration', peoples: ALL, blurb: 'Congress authorizes moving eastern nations west of the Mississippi, to what becomes Indian Territory.' },
  { year: 1831, endYear: 1850, title: 'Removals to Indian Territory', regions: ['United States'], category: 'migration', peoples: FIVE_TRIBES, blurb: 'The Choctaw, Muscogee (Creek), Chickasaw, Cherokee and Seminole are forced west. Thousands die on the way, on the Cherokee “Trail of Tears” alone about 4,000.' },
  { year: 1836, title: 'Treaty of Washington (1836)', regions: ['United States'], category: 'politics', peoples: ANISHINAABE, blurb: 'The Ottawa and Chippewa cede about 13.8 million acres of Michigan, reserving their right to hunt and fish on the ceded land.' },
  { year: 1837, title: 'Treaty of St. Peters', regions: ['United States'], category: 'politics', peoples: ANISHINAABE, blurb: 'The Ojibwe cede land in Wisconsin and Minnesota. Article 3 pays their mixed-blood relatives, who are listed in claim registers.' },
  { year: 1850, title: 'Robinson Treaties', regions: ['Canada'], category: 'politics', peoples: ANISHINAABE, blurb: 'Anishinaabe of the Lake Superior and Lake Huron shores sign treaties with the Crown over their lands, keeping reserves, annuities and the right to hunt and fish.' },
  { year: 1854, title: 'Treaty of La Pointe', regions: ['United States'], category: 'politics', peoples: ANISHINAABE, blurb: 'Lake Superior Ojibwe bands cede more land and gain permanent reservations.' },
  { year: 1855, title: 'Treaty of Detroit', regions: ['United States'], category: 'politics', peoples: ANISHINAABE, blurb: 'The Ottawa and Chippewa of Michigan accept land allotments in place of the 1836 reservations.' },
  { year: 1862, title: 'Manitoulin Island Treaty', regions: ['Canada'], category: 'politics', peoples: ANISHINAABE, blurb: 'Most of Manitoulin is ceded. Wiikwemkoong refuses to sign and remains unceded territory.' },
  { year: 1869, endYear: 1870, title: 'Red River Resistance', regions: ['Canada'], category: 'politics', peoples: METIS, blurb: 'The Métis under Louis Riel resist Canada taking over Rupert’s Land without their consent. Manitoba is created in 1870.' },
  { year: 1870, endYear: 1921, title: 'Métis scrip', regions: ['Canada'], category: 'politics', peoples: METIS, blurb: 'Canada issues scrip for land or money to settle Métis land claims on the Prairies. Much of it ends up with speculators.' },
  { year: 1876, title: 'Indian Act', regions: ['Canada'], category: 'politics', peoples: ALL, blurb: 'Canada’s law over First Nations: who has Indian status, how reserves are run, and much of daily life.' },
  { year: 1879, endYear: 1969, title: 'Indian boarding schools (US)', regions: ['United States'], category: 'culture', peoples: ALL, blurb: 'Carlisle opens in 1879. Federal boarding schools take many thousands of children from their families, aiming to erase their languages and cultures.' },
  { year: 1883, endYear: 1996, title: 'Residential schools (Canada)', regions: ['Canada'], category: 'culture', peoples: ALL, blurb: 'More than 150,000 First Nations, Métis and Inuit children are taken to church-run schools. The last one closes in 1996.' },
  { year: 1885, title: 'North-West Resistance', regions: ['Canada'], category: 'war', peoples: [...METIS, 'cree'], blurb: 'Métis and Cree fighters resist Canadian rule in Saskatchewan. Louis Riel is hanged for treason.' },
  { year: 1887, title: 'Dawes Act', regions: ['United States'], category: 'politics', peoples: ALL, blurb: 'Reservations are split into individual allotments and the “surplus” sold. About two-thirds of tribal land is lost by 1934.' },
  { year: 1898, endYear: 1907, title: 'Dawes Rolls', regions: ['United States'], category: 'politics', peoples: FIVE_TRIBES, blurb: 'Citizens of the Five Tribes in Indian Territory are enrolled, with a recorded “degree of blood”, before their land is allotted.' },
  { year: 1907, title: 'Oklahoma statehood', regions: ['United States'], category: 'politics', peoples: ALL, blurb: 'Indian Territory and Oklahoma Territory are joined as the state of Oklahoma.' },
  { year: 1908, endYear: 1910, title: 'Durant Roll', regions: ['United States'], category: 'politics', peoples: ANISHINAABE, blurb: 'Horace Durant lists the Ottawa and Chippewa of Michigan who descend from the 1836 treaty bands, for a payment owed under it.' },
  { year: 1924, title: 'Indian Citizenship Act', regions: ['United States'], category: 'politics', peoples: ALL, blurb: 'All Native Americans born in the United States become citizens.' },
  { year: 1934, title: 'Indian Reorganization Act', regions: ['United States'], category: 'politics', peoples: ALL, blurb: 'Allotment ends, and tribes are encouraged to adopt written constitutions.' },
  { year: 1953, endYear: 1968, title: 'Termination policy', regions: ['United States'], category: 'politics', peoples: ALL, blurb: 'Congress sets out to end federal recognition of tribes. More than 100 are terminated, and many families are moved to cities.' },
  { year: 1960, title: 'First Nations federal vote', regions: ['Canada'], category: 'politics', peoples: ALL, blurb: 'Status Indians can vote in federal elections without giving up their status.' },
  { year: 1951, endYear: 1991, title: 'Sixties Scoop', regions: ['Canada'], category: 'culture', peoples: ALL, blurb: 'From the 1950s to the 1980s, thousands of Indigenous children are taken into care and adopted, mostly into non-Indigenous families.' },
  { year: 1972, title: 'Sault Tribe recognized', regions: ['United States'], category: 'politics', peoples: ANISHINAABE, blurb: 'The Sault Ste. Marie Tribe of Chippewa Indians gains federal recognition.' },
  { year: 1978, title: 'Indian Child Welfare Act', regions: ['United States'], category: 'politics', peoples: ALL, blurb: 'Sets standards to keep Native children with their families and nations.' },
  { year: 1982, title: 'Aboriginal rights in the Constitution', regions: ['Canada'], category: 'politics', peoples: ALL, blurb: 'Section 35 recognizes Aboriginal and treaty rights, and names the Indian, Inuit and Métis peoples.' },
  { year: 1985, title: 'Bill C-31', regions: ['Canada'], category: 'politics', peoples: ALL, blurb: 'Indian status is restored to women who lost it by marrying a non-status man, and to their children.' },
  { year: 2003, title: 'R. v. Powley', regions: ['Canada'], category: 'politics', peoples: METIS, blurb: 'In a case from the Sault Ste. Marie Métis community, the Supreme Court recognizes Métis harvesting rights.' },
  { year: 2008, endYear: 2015, title: 'Apology and Truth and Reconciliation Commission', regions: ['Canada'], category: 'politics', peoples: ALL, blurb: 'Canada apologizes for residential schools. The commission records survivors’ accounts and issues 94 Calls to Action.' },
  { year: 2016, title: 'Daniels decision', regions: ['Canada'], category: 'politics', peoples: ALL, blurb: 'The Supreme Court rules that Métis and non-status Indians are “Indians” under the Constitution, a federal responsibility.' },
  { year: 2020, title: 'McGirt v. Oklahoma', regions: ['United States'], category: 'politics', peoples: FIVE_TRIBES, blurb: 'The Supreme Court rules the Muscogee (Creek) reservation was never disestablished.' },
]

export const CATEGORY_LABEL: Record<HistoryCategory, string> = {
  war: 'War & conflict',
  epidemic: 'Epidemic',
  politics: 'Politics',
  migration: 'Migration',
  economy: 'Economy',
  technology: 'Technology',
  culture: 'Society & culture',
}

/** Whether an entry belongs to a family with these connections (see heritageConnections). Entries without `peoples` always do. */
export function forPeoples(h: HistoryEvent, connections: ReadonlySet<string>): boolean {
  if (!h.peoples) return true
  return h.peoples.some((k) => (k === 'indigenous' ? connections.has(k) : [...connections].some((c) => c.includes(k))))
}

/** Historical events overlapping [from, to] that are relevant to any of the given countries and, for an entry tied to peoples, to these connections. */
export function historyFor(from: number, to: number, countries: Iterable<string>, connections: ReadonlySet<string> = new Set()): HistoryEvent[] {
  const set = new Set(countries)
  return HISTORY.filter((h) => {
    const end = h.endYear ?? h.year
    if (end < from || h.year > to || !forPeoples(h, connections)) return false
    return h.regions.includes('World') || h.regions.some((r) => set.has(r))
  }).sort((a, b) => a.year - b.year)
}
