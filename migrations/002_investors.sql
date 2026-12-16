CREATE TABLE lom_investors (
owner_id text NOT NULL,
investor_id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
name text NOT NULL,
group_name text,
kind text,
headquarters text,
origin text,
listing text,
strategy text,
evidence text,
reviewed_on date,
PRIMARY KEY (owner_id, investor_id),
UNIQUE (owner_id, name),
FOREIGN KEY (owner_id) REFERENCES london_office_monitor_state(user_id) ON DELETE CASCADE);
-- next
CREATE TABLE lom_aliases (
owner_id text NOT NULL,
alias text NOT NULL,
investor_id bigint,
evidence text,
PRIMARY KEY (owner_id, alias),
FOREIGN KEY (owner_id, investor_id) REFERENCES lom_investors(owner_id, investor_id));
-- next
CREATE TABLE lom_deals (
owner_id text NOT NULL,
deal_id text NOT NULL,
raw_buyer text,
raw_seller text,
original jsonb NOT NULL,
PRIMARY KEY (owner_id, deal_id),
FOREIGN KEY (owner_id) REFERENCES london_office_monitor_state(user_id) ON DELETE CASCADE);
-- next
CREATE TABLE lom_participants (
owner_id text NOT NULL,
deal_id text NOT NULL,
side text NOT NULL,
slot integer NOT NULL,
investor_id bigint,
raw_name text NOT NULL,
role text DEFAULT 'Principal'::text NOT NULL,
allocation_pct numeric,
vehicle text,
capital_country text,
proof text,
reviewed boolean DEFAULT false,
CHECK ((side = ANY (ARRAY['buyer'::text, 'seller'::text]))),
CHECK ((role = ANY (ARRAY['Principal'::text, 'Manager'::text, 'Adviser'::text, 'Unresolved'::text]))),
CHECK (((allocation_pct > (0)::numeric) AND (allocation_pct <= (100)::numeric))),
CHECK (((allocation_pct IS NULL) OR ((investor_id IS NOT NULL) AND (role = 'Principal'::text) AND reviewed AND (length(TRIM(BOTH FROM COALESCE(proof, ''::text))) > 0)))),
PRIMARY KEY (owner_id, deal_id, side, slot),
FOREIGN KEY (owner_id, deal_id) REFERENCES lom_deals(owner_id, deal_id) ON DELETE CASCADE,
FOREIGN KEY (owner_id, investor_id) REFERENCES lom_investors(owner_id, investor_id));
-- next
CREATE TABLE lom_review_log (
owner_id text,
created_at timestamp with time zone DEFAULT now(),
changes jsonb NOT NULL,
FOREIGN KEY (owner_id) REFERENCES london_office_monitor_state(user_id) ON DELETE CASCADE);
-- next
CREATE VIEW lom_current AS SELECT w.user_id owner_id,r->>'id' deal_id,r->>'status' status,(r->>'price')::numeric price FROM london_office_monitor_state w CROSS JOIN LATERAL jsonb_array_elements(w.state->'records') r WHERE w.user_id NOT LIKE 'seed:%';
-- next
CREATE OR REPLACE FUNCTION public.lom_key(v text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
 SELECT lower(regexp_replace(trim(coalesce(v,'')), '[[:space:]]+', ' ', 'g'))
$function$;
-- next
CREATE OR REPLACE FUNCTION public.lom_seed(u text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE p jsonb; k bigint; a text;
BEGIN
 FOR p IN SELECT value FROM jsonb_array_elements($catalog$[
 {
  "name": "Great Portland Estates",
  "aliases": [
   "GPE",
   "Great Portland Estates plc (GPE)"
  ],
  "kind": "REIT",
  "hq": "United Kingdom",
  "source": "https://www.gpe.co.uk/investors/shareholder-information/shareholder-faq/"
 },
 {
  "name": "British Land",
  "aliases": [],
  "kind": "REIT",
  "hq": "United Kingdom",
  "source": "https://www.britishland.com/"
 },
 {
  "name": "Landsec",
  "aliases": [
   "Land Securities"
  ],
  "kind": "REIT",
  "hq": "United Kingdom",
  "source": "https://www.landsec.com/en/investors/shareholders-equity-investors/uk-reit-regime-and-dividends"
 },
 {
  "name": "Aware Super",
  "aliases": [],
  "kind": "Pension fund",
  "hq": "Australia",
  "source": "https://delancey.com/wp-content/uploads/2025/07/IPE-RA-DARE.pdf#page=1",
  "origin": "Australia"
 },
 {
  "name": "Delancey",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "United Kingdom",
  "source": "https://delancey.com/wp-content/uploads/2025/07/IPE-RA-DARE.pdf#page=1"
 },
 {
  "name": "Norges Bank Investment Management",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "Norway",
  "source": "https://www.nbim.no/en/about-us/norges-bank-investment-management/",
  "origin": "Norway",
  "parent": "Norges Bank"
 },
 {
  "name": "CPP Investments",
  "aliases": [
   "CPPIB"
  ],
  "kind": "Pension fund",
  "hq": "Canada",
  "source": "https://www.cppinvestments.com/wp-content/uploads/2024/07/CPP-Investments-F2024-Annual-Report.pdf#page=11",
  "origin": "Canada"
 },
 {
  "name": "GIC",
  "aliases": [
   "GIC Private Ltd"
  ],
  "kind": "Sovereign wealth fund",
  "hq": "Singapore",
  "source": "https://www.gic.com.sg/who-we-are/faqs/",
  "origin": "Singapore"
 },
 {
  "name": "GIC Real Estate",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "Singapore",
  "source": "https://www.gic.com.sg/who-we-are/faqs/",
  "origin": "Singapore",
  "parent": "GIC"
 },
 {
  "name": "National Pension Service",
  "aliases": [
   "NPS",
   "South Korea National Pension"
  ],
  "kind": "Pension fund",
  "hq": "South Korea",
  "source": "https://fund.nps.or.kr/eng/orinsm/fndstts/getOHFD0001M0.do",
  "origin": "South Korea"
 },
 {
  "name": "Suntec REIT",
  "aliases": [],
  "kind": "REIT",
  "hq": "Singapore",
  "source": "https://www.suntecreit.com/corporate-profile.html"
 },
 {
  "name": "Universities Superannuation Scheme",
  "aliases": [
   "USS"
  ],
  "kind": "Pension fund",
  "hq": "United Kingdom",
  "source": "https://www.uss.co.uk/about-us/how-were-governed",
  "origin": "United Kingdom"
 },
 {
  "name": "Ho Bee Land",
  "aliases": [],
  "kind": "Property company",
  "hq": "Singapore",
  "source": "https://www.hobee.com/about/corporate-profile"
 },
 {
  "name": "Derwent London",
  "aliases": [],
  "kind": "REIT",
  "hq": "United Kingdom",
  "source": "https://www.derwentlondon.com/investors"
 },
 {
  "name": "CBRE Global Investors",
  "aliases": [
   "CBREGI",
   "CBRE GI"
  ],
  "kind": "Investment manager",
  "hq": null,
  "source": "https://www.cbreim.com/-/media/project/cbre/bussectors/cbreim/im/3-2-sustainability/cbre_2020_cr_report.pdf#page=8",
  "origin": null,
  "parent": "CBRE"
 },
 {
  "name": "CBRE Investment Management",
  "aliases": [
   "CBRE IM"
  ],
  "kind": "Investment manager",
  "hq": null,
  "source": "https://mediaassets.cbre.com/-/media/project/cbre/dotcom/global/about/corporate-responsibility/corporate-responsibility-report-2025/cbre-2025-corporate-responsibility-report.pdf#page=6",
  "origin": null,
  "parent": "CBRE"
 },
 {
  "name": "Aviva Investors",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "United Kingdom",
  "source": "https://www.avivainvestors.com/en-gb/about/",
  "origin": null,
  "parent": "Aviva"
 },
 {
  "name": "Royal London Asset Management",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "United Kingdom",
  "source": "https://www.rlam.com/impressum/",
  "origin": null,
  "parent": "Royal London"
 },
 {
  "name": "Royal London Asset Management Property",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "United Kingdom",
  "source": "https://www.royallondon.com/legal/companies/",
  "origin": null,
  "parent": "Royal London"
 },
 {
  "name": "Legal & General",
  "aliases": [
   "L&G"
  ],
  "kind": "Insurance company",
  "hq": "United Kingdom",
  "source": "https://www.legalandgeneral.com/insurance/"
 },
 {
  "name": "Helical",
  "aliases": [],
  "kind": "Developer",
  "hq": "United Kingdom",
  "source": "https://www.helical.co.uk/"
 },
 {
  "name": "Union Investment",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "Germany",
  "source": "https://karriere.union-investment.de/professionals/immobilien"
 },
 {
  "name": "Union Investment Real Estate",
  "aliases": [
   "Union Investment RE"
  ],
  "kind": "Investment manager",
  "hq": "Germany",
  "source": "https://karriere.union-investment.de/professionals/immobilien",
  "origin": null,
  "parent": "Union Investment"
 },
 {
  "name": "PSP Investments",
  "aliases": [
   "PSP Investment",
   "PSP"
  ],
  "kind": "Pension fund",
  "hq": "Canada",
  "source": "https://www.investpsp.com/en/psp-investments-in-canada/",
  "origin": "Canada"
 },
 {
  "name": "Pontegadea",
  "aliases": [],
  "kind": "Family office",
  "hq": "Spain",
  "source": "https://www.cbinsights.com/investor/pontegadea-group"
 },
 {
  "name": "Pontegadea UK Ltd",
  "aliases": [],
  "kind": "Property company",
  "hq": "United Kingdom",
  "origin": null,
  "parent": "Pontegadea"
 },
 {
  "name": "Blackstone",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "United States",
  "source": "https://www.blackstone.com/"
 },
 {
  "name": "M&G Real Estate",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "United Kingdom",
  "source": "https://www.mandginvestments.com/realestate/en-gb",
  "origin": null,
  "parent": "M&G"
 },
 {
  "name": "Hines",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "United States",
  "source": "https://www.hines.com/investment-management"
 },
 {
  "name": "Nuveen",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "United States",
  "source": "https://www.sec.gov/Archives/edgar/data/1084380/000093041326002200/c116886_ex99-d1.htm",
  "origin": null,
  "parent": "TIAA"
 },
 {
  "name": "Deka Immobilien",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "Germany",
  "source": "https://theorg.com/org/deka-immobilien/teams/investment-management",
  "origin": null,
  "parent": "Deka"
 },
 {
  "name": "Schroders Capital UK Real Estate Fund",
  "aliases": [],
  "kind": "Property fund",
  "hq": "United Kingdom",
  "source": "https://www.schroders.com/en-gb/uk/institutional/funds-and-strategies/sc-real-estate-uk/",
  "origin": null,
  "parent": "Schroders"
 },
 {
  "name": "Korea Investment Corporation",
  "aliases": [
   "KIC"
  ],
  "kind": "Sovereign wealth fund",
  "hq": "South Korea",
  "source": "https://www.kic.kr/en/investment/portfolio",
  "origin": "South Korea"
 },
 {
  "name": "APG",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "Netherlands",
  "source": "https://apg.nl/en/expertises/investing/"
 },
 {
  "name": "J.P. Morgan",
  "aliases": [
   "JP Morgan"
  ],
  "kind": "Financial institution",
  "hq": "United States",
  "source": "https://www.jpmorganchase.com/content/dam/jpmc/jpmorgan-chase-and-co/investor-relations/documents/quarterly-earnings/2025/4th-quarter/corp-10k-2025.pdf#page=3",
  "origin": null,
  "parent": "JPMorgan Chase"
 },
 {
  "name": "Barings Real Estate",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "United States",
  "source": "https://www.barings.com/en-co/institutional/about/team/michael-flynn",
  "origin": null,
  "parent": "Barings"
 },
 {
  "name": "TPG Angelo Gordon",
  "aliases": [],
  "kind": "Investment manager",
  "hq": "United States",
  "source": "https://www.tpg.com/news-and-insights/tpg-completes-acquisition-of-angelo-gordon",
  "origin": null,
  "parent": "TPG"
 },
 {
  "name": "Aviva",
  "aliases": [],
  "kind": "Insurance company",
  "hq": "United Kingdom",
  "source": "https://www.aviva.co.uk/services/about-our-business/about-us/aviva-company-details/"
 },
 {
  "name": "Royal London",
  "aliases": [],
  "kind": "Insurance company",
  "hq": "United Kingdom",
  "source": "https://www.royallondon.com/legal/companies/"
 },
 {
  "name": "Google",
  "aliases": [],
  "kind": "Corporate",
  "hq": "United States",
  "source": "https://www.sec.gov/Archives/edgar/data/1652044/000165204426000018/googexhibit2101q42025.htm",
  "origin": null,
  "parent": "Alphabet"
 },
 {
  "name": "Merseyside Pension Fund",
  "aliases": [],
  "kind": "Pension fund",
  "hq": "United Kingdom",
  "source": "https://lgpsboard.org/wp-content/uploads/2026/03/Merseyside-2425-final.pdf#page=36",
  "origin": "United Kingdom"
 },
 {
  "name": "City of London Corporation",
  "aliases": [
   "City of London Corp."
  ],
  "kind": "Government",
  "hq": "United Kingdom"
 },
 {
  "name": "Lai Wing-To",
  "aliases": [
   "Lai Wing To"
  ],
  "kind": "Individual"
 },
 {
  "name": "Orchard Street Investment Management",
  "aliases": [
   "Orchard Street Invst.Mgmnt"
  ],
  "kind": "Investment manager",
  "hq": "United Kingdom"
 },
 {
  "name": "AGC Equity Partners",
  "aliases": [
   "AGC Equity Partner"
  ],
  "kind": "Investment manager"
 },
 {
  "name": "Life Science REIT",
  "aliases": [],
  "kind": "REIT"
 },
 {
  "name": "LINK REIT",
  "aliases": [],
  "kind": "REIT"
 },
 {
  "name": "Brookfield",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Barings",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Aberdeen Standard",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Abrdn",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Aberdeen",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Invesco Real Estate",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Tristan Capital Partners",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "DWS",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "DWS Group",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Ares Management",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Meadow Partners",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Bain Capital",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Starwood Capital",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "BlackRock",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Cheyne Capital",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "AXA Investment",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Federated Hermes",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Hermes",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Beltane Asset Management",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Strategic Value Partners",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Goldman Sachs",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Patrizia",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Feldberg Capital",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Capreon",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Kennedy Wilson",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "KGAL Investment",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Henderson Park",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "BMO Commercial",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Lothbury",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Columbia Threadneedle",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Addington Capital",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Nuveen RE",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Threadneedle Investment",
  "aliases": [],
  "kind": "Investment manager"
 },
 {
  "name": "Stanhope",
  "aliases": [],
  "kind": "Developer"
 },
 {
  "name": "Lendlease",
  "aliases": [],
  "kind": "Developer"
 },
 {
  "name": "Ballymore",
  "aliases": [],
  "kind": "Developer"
 },
 {
  "name": "Oval Real Estate",
  "aliases": [],
  "kind": "Developer"
 },
 {
  "name": "HB Reavis",
  "aliases": [],
  "kind": "Developer"
 },
 {
  "name": "Greycoat",
  "aliases": [],
  "kind": "Developer"
 },
 {
  "name": "Morgan Capital",
  "aliases": [],
  "kind": "Developer"
 },
 {
  "name": "HUB Capital",
  "aliases": [],
  "kind": "Developer"
 },
 {
  "name": "Mitsubishi Estate London",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Mitsui Fudosan",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Kerry Properties",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Wing Tai Properties",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Chinese Estates",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Chinachem Group",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "CC Land",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Lazari Investment",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Grosvenor",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Brockton Everlast",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Criterion Capital",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "CK Asset Mgmt",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Poly Global",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Topland",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Ivanhoe Cambridge",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "LRC",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Global Holdings Management Group",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "LabTech",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Habro",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Sotetsu Urban Creates",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Yasuda Real Estate",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Capital & Countries Plc",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Amsprop",
  "aliases": [],
  "kind": "Property company"
 },
 {
  "name": "Chanel",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Omnicom",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Uniserve Group",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Obayashi",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Fortinet",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Travelodge",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Whitbread",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Penguin Random House",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Allwyn Entertainment",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "INGKA",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "KPMG",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "BP",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Ferrero",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Condé Nast",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Dalata Hotel Group",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "State Street",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Nomura",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Arora Group",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Staycity",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "Global Relay",
  "aliases": [],
  "kind": "Corporate"
 },
 {
  "name": "State Bank of India",
  "aliases": [],
  "kind": "Financial institution"
 },
 {
  "name": "Deutsche Bank",
  "aliases": [],
  "kind": "Financial institution"
 },
 {
  "name": "Citigroup",
  "aliases": [],
  "kind": "Financial institution"
 },
 {
  "name": "UBS",
  "aliases": [],
  "kind": "Financial institution"
 },
 {
  "name": "Korean Investment Securities",
  "aliases": [],
  "kind": "Financial institution"
 },
 {
  "name": "Arbuthnot Lathum & Co Ltd",
  "aliases": [],
  "kind": "Financial institution"
 },
 {
  "name": "Rothesay",
  "aliases": [],
  "kind": "Insurance company"
 },
 {
  "name": "AXA",
  "aliases": [],
  "kind": "Insurance company"
 },
 {
  "name": "Royal College of Anaesthetists",
  "aliases": [],
  "kind": "Education / non-profit"
 },
 {
  "name": "Ellison Institute of Technology",
  "aliases": [],
  "kind": "Education / non-profit"
 },
 {
  "name": "London School of Economics",
  "aliases": [],
  "kind": "Education / non-profit"
 },
 {
  "name": "The Honourable Society of Lincoln’s Inn",
  "aliases": [],
  "kind": "Education / non-profit"
 },
 {
  "name": "UK Government",
  "aliases": [],
  "kind": "Government"
 },
 {
  "name": "British Airways New Airways Pensions Scheme",
  "aliases": [],
  "kind": "Pension fund"
 },
 {
  "name": "WELPUT",
  "aliases": [],
  "kind": "Property fund"
 }
]$catalog$::jsonb) LOOP
  INSERT INTO lom_investors(owner_id,name,kind,headquarters,origin,group_name,evidence,reviewed_on)
  VALUES(u,p->>'name',p->>'kind',p->>'hq',p->>'origin',p->>'parent',p->>'source',CASE WHEN p->>'source' IS NOT NULL THEN DATE '2026-12-15' END)
  RETURNING investor_id INTO k;
  FOR a IN SELECT jsonb_array_elements_text(p->'aliases') UNION SELECT p->>'name' LOOP
   INSERT INTO lom_aliases VALUES(u,lom_key(a),k,p->>'source') ON CONFLICT DO NOTHING;
  END LOOP;
 END LOOP;
END $function$;
-- next
CREATE OR REPLACE FUNCTION public.lom_split(u text, d text, s text, label text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE names text[]; part text; k bigint; n int:=0; platform text; src text;
BEGIN
 DELETE FROM lom_participants WHERE owner_id=u AND deal_id=d AND side=s;
 names:=CASE lom_key(label)
 WHEN 'gamuda land castleforge' THEN ARRAY['Gamuda Land','Castleforge']
 WHEN 'l&g mitsubishi' THEN ARRAY['L&G','Mitsubishi']
 WHEN 'morgan capital partners llp bnf capital partners' THEN ARRAY['Morgan Capital Partners LLP','BNF Capital Partners']
 WHEN 'gic real estate oaktree capital group, llc' THEN ARRAY['GIC Real Estate','Oaktree Capital Group, LLC']
 WHEN 'macquaire, sun hung kai & co, dpk quay ltd' THEN ARRAY['Macquaire','Sun Hung Kai & Co','DPK Quay Ltd']
 WHEN 'axa reim, hanwa & gingko tree' THEN ARRAY['Axa REIM','Hanwa','Gingko Tree']
 WHEN 'legal and general' THEN ARRAY[label]
 ELSE regexp_split_to_array(coalesce(label,''),'[+/]|[ ]+and[ ]+','i') END;
 IF lom_key(label) IN ('delancey / aware super','aware super / delancey') THEN
  platform:='DARE';src:='https://delancey.com/wp-content/uploads/2025/07/IPE-RA-DARE.pdf';
 END IF;
 FOREACH part IN ARRAY names LOOP
  n:=n+1;part:=trim(part);k:=NULL;
  IF lom_key(part) NOT IN ('','-','—','unknown','conf.','receivers','n/a','undisclosed','confidential','hnw private','local government pension scheme')
     AND lom_key(part) !~ '^private( |$)' AND lom_key(part) !~ '^(undisclosed|not disclosed)' THEN
   SELECT investor_id INTO k FROM lom_aliases WHERE owner_id=u AND alias=lom_key(part);
   IF k IS NULL THEN
    INSERT INTO lom_investors(owner_id,name) VALUES(u,part) ON CONFLICT(owner_id,name) DO UPDATE SET name=excluded.name RETURNING investor_id INTO k;
    INSERT INTO lom_aliases(owner_id,alias,investor_id) VALUES(u,lom_key(part),k);
   END IF;
  END IF;
  INSERT INTO lom_participants(owner_id,deal_id,side,slot,investor_id,raw_name,role,vehicle,proof)
   VALUES(u,d,s,n,k,part,CASE WHEN k IS NULL THEN 'Unresolved' ELSE 'Principal' END,platform,src);
 END LOOP;
END $function$;
-- next
CREATE OR REPLACE FUNCTION public.lom_sync(u text, rows_in jsonb)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE r jsonb; prev lom_deals%ROWTYPE; fresh boolean;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM lom_investors WHERE owner_id=u) THEN PERFORM lom_seed(u); END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(rows_in) LOOP
  SELECT * INTO prev FROM lom_deals WHERE owner_id=u AND deal_id=r->>'id';
  fresh:=NOT FOUND;
  IF fresh THEN
   INSERT INTO lom_deals VALUES(u,r->>'id',r->>'buyer',r->>'seller',r);
  ELSIF prev.raw_buyer IS DISTINCT FROM r->>'buyer' OR prev.raw_seller IS DISTINCT FROM r->>'seller' THEN
   UPDATE lom_deals SET raw_buyer=r->>'buyer',raw_seller=r->>'seller' WHERE owner_id=u AND deal_id=r->>'id';
  END IF;
  IF fresh OR prev.raw_buyer IS DISTINCT FROM r->>'buyer' THEN PERFORM lom_split(u,r->>'id','buyer',r->>'buyer'); END IF;
  IF fresh OR prev.raw_seller IS DISTINCT FROM r->>'seller' THEN PERFORM lom_split(u,r->>'id','seller',r->>'seller'); END IF;
 END LOOP;
END $function$;
-- next
CREATE OR REPLACE FUNCTION public.lom_changed()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
 IF NEW.user_id NOT LIKE 'seed:%' AND (TG_OP='INSERT' OR NEW.state->'records' IS DISTINCT FROM OLD.state->'records') THEN
  PERFORM lom_sync(NEW.user_id,NEW.state->'records');
 END IF;
 RETURN NEW;
END $function$;
-- next
CREATE OR REPLACE FUNCTION public.lom_directory(u text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
 SELECT jsonb_build_object(
 'people',coalesce((SELECT jsonb_agg((to_jsonb(i)-'owner_id')||jsonb_build_object('aliases',(SELECT jsonb_agg(alias) FROM lom_aliases a WHERE a.owner_id=u AND a.investor_id=i.investor_id)) ORDER BY name) FROM lom_investors i WHERE owner_id=u AND EXISTS (SELECT 1 FROM lom_aliases z WHERE z.owner_id=u AND z.investor_id=i.investor_id)),'[]'::jsonb),
 'links',coalesce((SELECT jsonb_agg(to_jsonb(p)-'owner_id' ORDER BY p.deal_id,p.side,p.slot) FROM lom_participants p JOIN lom_current d USING(owner_id,deal_id) WHERE p.owner_id=u),'[]'::jsonb))
$function$;
-- next
CREATE OR REPLACE FUNCTION public.lom_review(u text, rev integer, input jsonb)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE target bigint; delta int; x jsonb; party bigint; n int:=0; d text:=input->>'deal'; s text:=input->>'side';
BEGIN
 UPDATE london_office_monitor_state SET revision=revision+1,updated_at=now() WHERE user_id=u AND revision=rev RETURNING revision INTO delta;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF input->>'mode'='profile' THEN
  target:=(input->>'id')::bigint;
  UPDATE lom_investors SET kind=nullif(input->>'kind',''),group_name=nullif(input->>'group_name',''),headquarters=nullif(input->>'headquarters',''),
  origin=nullif(input->>'origin',''),listing=nullif(input->>'listing',''),strategy=nullif(input->>'strategy',''),evidence=input->>'proof',reviewed_on=current_date
  WHERE owner_id=u AND investor_id=target;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid profile'; END IF;
 ELSIF input->>'mode'='merge' THEN
  target:=(input->>'target')::bigint;party:=(input->>'id')::bigint;
  IF party=target OR NOT EXISTS(SELECT 1 FROM lom_investors WHERE owner_id=u AND investor_id=target)
  OR EXISTS(SELECT 1 FROM lom_participants p JOIN lom_participants q USING(owner_id,deal_id,side) WHERE p.owner_id=u AND p.investor_id=party AND q.investor_id=target)
  THEN RAISE EXCEPTION 'Invalid alias'; END IF;
  UPDATE lom_aliases SET investor_id=target,evidence=input->>'proof' WHERE owner_id=u AND investor_id=party;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid profile'; END IF;
  UPDATE lom_participants SET investor_id=target WHERE owner_id=u AND investor_id=party;
 ELSIF input->>'mode'='side' AND s IN ('buyer','seller') AND EXISTS(SELECT 1 FROM lom_current WHERE owner_id=u AND deal_id=d) THEN
  DELETE FROM lom_participants WHERE owner_id=u AND deal_id=d AND side=s;
  FOR x IN SELECT value FROM jsonb_array_elements(input->'rows') LOOP
   n:=n+1;
   SELECT investor_id INTO party FROM lom_aliases WHERE owner_id=u AND alias=lom_key(x->>'name');
   IF party IS NULL AND trim(x->>'name')<>'' THEN
    INSERT INTO lom_investors(owner_id,name) VALUES(u,trim(x->>'name')) RETURNING investor_id INTO party;
    INSERT INTO lom_aliases VALUES(u,lom_key(x->>'name'),party,input->>'proof');
   END IF;
   INSERT INTO lom_participants VALUES(u,d,s,n,party,x->>'name',CASE WHEN party IS NULL THEN 'Unresolved' ELSE x->>'role' END,
    nullif(x->>'pct','')::numeric,nullif(input->>'vehicle',''),nullif(x->>'country',''),input->>'proof',true);
  END LOOP;
  IF n=0 OR EXISTS(SELECT 1 FROM lom_participants WHERE owner_id=u AND deal_id=d AND side=s GROUP BY investor_id HAVING count(*)>1)
    OR (SELECT sum(allocation_pct) FROM lom_participants WHERE owner_id=u AND deal_id=d AND side=s)>100 THEN RAISE EXCEPTION 'Invalid allocations'; END IF;
 ELSE RAISE EXCEPTION 'Invalid review'; END IF;
 INSERT INTO lom_review_log(owner_id,changes) VALUES(u,input);
 RETURN delta;
END $function$;
-- next
CREATE TRIGGER lom_refresh AFTER INSERT OR UPDATE OF state ON london_office_monitor_state FOR EACH ROW EXECUTE FUNCTION lom_changed();
-- next
SELECT lom_sync(user_id,state->'records') FROM london_office_monitor_state WHERE user_id NOT LIKE 'seed:%' AND jsonb_array_length(state->'records')>0;
