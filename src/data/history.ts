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
}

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

/** Historical events overlapping [from, to] that are relevant to any of the given countries. */
export function historyFor(from: number, to: number, countries: Iterable<string>): HistoryEvent[] {
  const set = new Set(countries)
  return HISTORY.filter((h) => {
    const end = h.endYear ?? h.year
    if (end < from || h.year > to) return false
    return h.regions.includes('World') || h.regions.some((r) => set.has(r))
  }).sort((a, b) => a.year - b.year)
}
