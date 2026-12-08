/**
 * Curated Ethiopia hospitality/travel expertise + dynamic live public web
 * retrieval (DuckDuckGo Instant Answer, Wikipedia Search, Wikivoyage Search)
 * for Hotels, Flights, Shuttles, Conference Halls, and general Ethiopia travel.
 * Payment/billing topics remain strictly out of scope.
 */

import {
    detectPromptInjection,
    isSafeHttpOrRelativeUrl,
    sanitizeUntrustedText,
} from './ai-security';

export interface WebTravelSnippet {
    title: string;
    summary: string;
    url: string;
    source: 'Wikipedia' | 'Wikivoyage' | 'DuckDuckGo';
}

export interface DistrictGuide {
    key: string;
    name: string;
    bestFor: string;
    airportDrive: string;
    highlights: string;
    notableStays: string;
}

export const ADDIS_DISTRICTS: DistrictGuide[] = [
    {
        key: 'bole',
        name: 'Bole (Bole Medhanialem · Atlas · Cameroon St)',
        bestFor: 'First-time visitors, airport transit, dining, cafes & international business access',
        airportDrive: '5–15 min (3–4 km from Bole International Airport)',
        highlights:
            'Closest major district to ADD airport with modern hotels, malls, specialty coffee shops, and international restaurants.',
        notableStays:
            'Ethiopian Skylight Hotel (adjacent to ADD), Best Western Plus Addis Ababa, Best Western Premier Dynasty, Ramada Addis, Golden Tulip',
    },
    {
        key: 'kazanchis',
        name: 'Kazanchis (Kirkos · UNECA Corridor)',
        bestFor: 'UN / NGO summits, diplomatic delegations, government meetings & large conferences',
        airportDrive: '15–22 min (6.5 km from ADD)',
        highlights:
            'Home to the UN Economic Commission for Africa (UNECA), major high-rise conference hotels, and central access toward Meskel Square.',
        notableStays:
            'Radisson Blu Hotel Addis Ababa, Hyatt Regency Addis Ababa, Hilton Addis Ababa, Elilly International Hotel, Inter Luxury Hotel',
    },
    {
        key: 'sarbet',
        name: 'Sarbet / Old Airport / Lideta (AU Corridor)',
        bestFor: 'African Union (AU) delegates, embassies, quiet family or longer stays',
        airportDrive: '18–28 min (8.2 km from ADD)',
        highlights:
            'Leafy embassy neighborhood near African Union HQ with spacious apartment-style suites and calm evening dining.',
        notableStays: 'Diplomatic & boutique suites around Sarbet, AU HQ, and Old Airport',
    },
    {
        key: 'piazza',
        name: 'Piazza / Taitu St / Arada (Historic Center)',
        bestFor: 'Heritage sightseeing, museums, historic architecture & luxury flagship stays',
        airportDrive: '25–35 min (10.5 km from ADD)',
        highlights:
            'Close to National Museum ("Lucy"), Holy Trinity Cathedral, St. George Cathedral, and Entoto foothills.',
        notableStays: 'Sheraton Addis (Taitu St heritage palace corridor), boutique Piazza hotels',
    },
    {
        key: 'bishoftu',
        name: 'Bishoftu (Debre Zeit Crater Lakes)',
        bestFor: 'Weekend resort getaways, family wellness/spa & executive team retreats',
        airportDrive: '45–60 min (~45 km via Addis–Adama Expressway)',
        highlights:
            'Volcanic crater lakes (Kuriftu, Hora, Babogaya, Bishoftu) offering warmer weather and lakeside resorts outside city traffic.',
        notableStays: 'Kuriftu Resort & Spa Bishoftu, lakeside conference & spa resorts',
    },
];

export const REGIONAL_HUBS: Record<string, string> = {
    Bishoftu:
        '**Bishoftu** (45 km / ~45–60 min southeast via expressway) is Ethiopia’s top weekend resort getaway, famous for Lake Hora, Lake Kuriftu, spas, and calm executive retreats.',
    'Bahir Dar':
        '**Bahir Dar** (~1 hr flight `ADD → BJR`) is best for **Lake Tana island monasteries** and the **Blue Nile Falls**, with breezy palm-lined lakefront hotels.',
    Lalibela:
        '**Lalibela** (~1 hr 10 min flight `ADD → LLI`) is a UNESCO World Heritage highland town famous for its 12th-century **rock-hewn churches**; mountain-view eco-lodges near the church compounds book out early around holidays.',
    Hawassa:
        '**Hawassa** (~4 hr drive or flight `ADD → AWA`) sits along **Lake Hawassa** and is popular for lakeside family resorts, Amora Gedel fish market views, and regional conferences.',
    Gondar:
        '**Gondar** (~1 hr 15 min flight `ADD → GDQ`) features the **Fasil Ghebbi Royal Enclosure** and serves as the main base toward the **Simien Mountains**.',
    'Arba Minch':
        '**Arba Minch** (`ADD → AMH`) overlooks twin Rift Valley lakes **Abaya and Chamo** and borders **Nechisar National Park**.',
    'Dire Dawa':
        '**Dire Dawa** (`ADD → DIR`) offers historic railway heritage and is the primary flight gateway (about 1 hr by road) to the walled historic city of **Harar**.',
    Adama:
        '**Adama** (~90 min via the Addis–Adama Expressway) is a key Oromia convention and weekend transit hub en route to Rift Valley lakes.',
    Mekelle:
        '**Mekelle** (`ADD → MQX`) is Tigray’s regional commercial and aviation hub connecting northern highland routes.',
};

export interface KnowledgeFocusInput {
    message: string;
    destinationCity: string;
    districtHint: string | null;
    mentionedHotels: string[];
    hasHotelIntent: boolean;
    hasFlightIntent: boolean;
    hasShuttleIntent: boolean;
    hasConferenceIntent: boolean;
    hasAdvisoryIntent: boolean;
}

/** Synthesizes concise Ethiopia advisory notes for hotels, locations, flights, shuttles, halls & travel logistics. */
export function buildCuratedEthiopiaAdvice(input: KnowledgeFocusInput): string[] {
    const sections: string[] = [];
    const text = input.message || '';

    for (const hotel of input.mentionedHotels.slice(0, 3)) {
        sections.push(buildHotelSpotlightNote(hotel));
    }

    if (input.districtHint) {
        const matched = ADDIS_DISTRICTS.find(
            (d) => d.key === input.districtHint?.toLowerCase(),
        );
        if (matched) {
            sections.push(
                `**Location Guide — ${matched.name}:**\n• **Best for:** ${matched.bestFor}\n• **From Bole Airport (ADD):** ${matched.airportDrive}\n• **Highlights:** ${matched.highlights}\n• **Known properties:** ${matched.notableStays}`,
            );
        }
    }

    const asksAddisAreaComparison =
        /\b(area|areas|location|locations|neighborhood|neighbourhood|district|where\s+to\s+stay|best\s+place)\b/i.test(
            text,
        ) || /(አካባቢ|የት)/.test(text);

    if (
        (asksAddisAreaComparison ||
            input.hasHotelIntent ||
            (input.hasAdvisoryIntent &&
                !input.hasFlightIntent &&
                !input.hasShuttleIntent &&
                !input.hasConferenceIntent)) &&
        !input.districtHint &&
        input.mentionedHotels.length === 0 &&
        input.destinationCity === 'Addis Ababa'
    ) {
        sections.push(
            [
                '**Where is Best to Stay in Addis Ababa?**',
                '• **Near Airport / Transit & Dining → Bole:** 5–15 min from `ADD`, vibrant cafes/restaurants, ideal for short layovers or smooth airport access.',
                '• **Conferences, UN / Embassies → Kazanchis:** Steps from UNECA with Addis’s largest business ballrooms & high-rise 5-star hotels.',
                '• **African Union & Quiet Diplomatic Stays → Sarbet / Old Airport:** Close to AU HQ and calm residential streets.',
                '• **Heritage, Museums & Resort Relaxation → Piazza / Taitu St** (or **Bishoftu Crater Lakes** 45–60 min away for spa retreats).',
            ].join('\n'),
        );
    } else if (
        input.destinationCity !== 'Addis Ababa' &&
        REGIONAL_HUBS[input.destinationCity]
    ) {
        sections.push(REGIONAL_HUBS[input.destinationCity]);
    }

    if (input.hasFlightIntent) {
        sections.push(
            [
                '**Flights & Bole International Airport (`ADD`) Guide:**',
                '• **Terminals:** Terminal 2 handles most international flights; Terminal 1 handles domestic & regional departures (operated chiefly by **Ethiopian Airlines**).',
                '• **Key Domestic Spokes from ADD:** Bahir Dar (`BJR`), Lalibela (`LLI`), Gondar (`GDQ`), Hawassa (`AWA`), Dire Dawa (`DIR`), Arba Minch (`AMH`), Jimma (`JIM`), and Mekelle (`MQX`) — most take ~50–75 min.',
                '• **Timing Tip:** Arrive **3 hrs** before international departures and **1.5–2 hrs** before domestic flights; allow **2.5–3 hrs** between international arrival and a domestic connection at ADD.',
            ].join('\n'),
        );
    }

    if (input.hasShuttleIntent) {
        sections.push(
            [
                '**Airport Shuttles & Transfers from Bole (`ADD`):**',
                '• **Typical Transfer Times:** Bole area **10–15 min** (~3.5 km) · Kazanchis **15–22 min** (~6.5 km) · Sarbet/AU **18–28 min** (~8.2 km) · Piazza **25–35 min** (~10.5 km) · Bishoftu **45–60 min** (~45 km).',
                '• **Best Choice:** Pre-booked **BookAddis hotel shuttles** (sedans, SUVs & group vans with arrivals meet-and-greet) are best for late-night arrivals, families with luggage, or when landing without a local SIM. For everyday city hops, local ride apps include **RIDE (8294)**, **FERES (6090)**, and **Yango**.',
            ].join('\n'),
        );
    }

    if (input.hasConferenceIntent) {
        sections.push(
            [
                '**Best Conference Halls & Event Locations:**',
                '• **Best Areas:** **Kazanchis** (closest to UNECA & ministries, large diplomatic ballrooms), **Bole** (best for international fly-in guests 10–15 min from ADD), **Sarbet** (near AU HQ), and **Bishoftu** (lakeside executive retreats).',
                '• **Layouts & Sizing:** **Theater** maximizes capacity for keynotes; **Classroom** suits multi-day workshops; **U-Shape / Boardroom** fits interactive meetings (15–50 people); **Banquet** works for galas.',
                '• **Checklist:** Confirm backup generator power, redundant fiber Wi-Fi, dual screens/projectors, translation booths (for international summits), and catering breaks.',
            ].join('\n'),
        );
    }

    if (/\b(weather|climate|rain|rainy|season|temperature|cold|warm|best\s+time|altitude|elevation)\b/i.test(text)) {
        sections.push(
            '**Ethiopia Climate & Best Time to Visit:** Addis Ababa sits at ~2,355m elevation, so days are mild (~20–25°C) while nights drop cool (~8–13°C) year-round. **October–May** is dry, sunny peak season (including Meskel, Genna & Timkat); **June–September** is the green rainy season (`Kiremt`), requiring a light rain jacket and extra traffic buffer.',
        );
    }

    if (/\b(visa|e-?visa|arrival\s+visa|passport|yellow\s+fever|customs|sim\s*card|ethio\s*telecom|safaricom|internet|wifi)\b/i.test(text)) {
        sections.push(
            '**Arrival, e-Visa & Connectivity Tips:** Many international nationalities use Ethiopia’s official **e-Visa** online prior to flying into `ADD` (some African & diplomatic travelers also qualify on arrival — check current entry rules for your passport before travel). At Terminal 2 arrivals, both **Ethio telecom** and **Safaricom Ethiopia** counters offer instant tourist 4G/5G SIM cards.',
        );
    }

    return sections;
}

function buildHotelSpotlightNote(hotelName: string): string {
    switch (hotelName.toLowerCase()) {
        case 'skylight':
            return '**Ethiopian Skylight Hotel (Bole Airport Corridor):** Best for international transit, airline crews, large delegations, and immediate airport convenience — located ~5 min from Bole Terminal 2 with 1,000+ rooms, multiple global restaurants, and grand conference halls.';
        case 'sheraton':
            return '**Sheraton Addis (Taitu St · Between Piazza & Kazanchis):** Iconic Luxury Collection landmark set in landscaped hills — best for VIP diplomatic visits, weddings, resort-style pool grounds, and heritage luxury centrally located ~20–25 min from Bole Airport.';
        case 'radisson':
            return '**Radisson Blu Hotel Addis Ababa (Kazanchis):** Located right in the UNECA business quarter (~15–20 min from ADD) — strong choice for UN/NGO delegates, modern meeting floors, and walkable corporate access.';
        case 'hyatt':
            return '**Hyatt Regency Addis Ababa (Meskel Square / Kazanchis edge):** Contemporary 5-star business & summit property overlooking Meskel Square — prized for modern design, quiet executive lounges, and fast access to both Bole and Kazanchis.';
        case 'hilton':
            return '**Hilton Addis Ababa (Menelik II Ave · Kazanchis):** Heritage international business hotel with expansive gardens, geothermal-heated outdoor pool, tennis/fitness complex, and established conference facilities near UNECA.';
        case 'best western':
            return '**Best Western Plus / Premier Dynasty (Bole):** Practical upper-midscale corporate & transit favorites inside Bole (~10 min from ADD) surrounded by restaurants and embassies.';
        case 'kuriftu':
            return '**Kuriftu Resort & Spa (Bishoftu / Entoto / Bahir Dar):** Premier Ethiopian boutique resort brand known for crater-lake infinity views in Bishoftu (~45–60 min from Addis), full spa treatments, and executive retreats.';
        default:
            return `**${hotelName}:** Compare live BookAddis availability, room configurations, and distance from Bole Airport or the Kazanchis/AU business districts before booking.`;
    }
}

function trimSnippet(raw: string, maxLen = 300): string {
    const clean = sanitizeUntrustedText(raw, { maxLen: maxLen + 80 });
    if (clean.length <= maxLen) return clean;
    const cut = clean.slice(0, maxLen).replace(/\s+\S*$/, '').trim();
    return cut ? `${cut}…` : `${clean.slice(0, maxLen)}…`;
}

function buildDynamicSearchQuery(input: KnowledgeFocusInput): string {
    const raw = input.message
        .replace(/^(hi|hello|hey|please|can you|could you|tell me|what is|where is|which is)\s+/i, '')
        .replace(/[?!.]+$/g, '')
        .trim();

    if (raw.length < 3) {
        return input.destinationCity === 'Addis Ababa'
            ? 'Addis Ababa travel'
            : `${input.destinationCity} Ethiopia`;
    }

    const hasEthiopiaWord =
        /\b(ethiopia|addis|lalibela|gondar|bahir\s*dar|bishoftu|hawassa|axum|harar|bole|uneca|african\s+union|ethiopian\s+airlines)\b/i.test(
            raw,
        );

    return hasEthiopiaWord ? raw.slice(0, 110) : `${raw.slice(0, 95)} Ethiopia`;
}

async function fetchMediaWikiExtract(
    host: 'en.wikipedia.org' | 'en.wikivoyage.org',
    source: 'Wikipedia' | 'Wikivoyage',
    query: string,
): Promise<WebTravelSnippet | null> {
    try {
        const url = `https://${host}/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
            query,
        )}&gsrlimit=2&prop=extracts|info&exintro=1&explaintext=1&exchars=420&inprop=url&format=json&origin=*`;
        const res = await fetch(url, {
            headers: {
                Accept: 'application/json',
                'User-Agent': 'BookAddisTravelConcierge/1.0 (https://bookaddis.com)',
            },
            cache: 'no-store',
            signal: AbortSignal.timeout(1400),
        });
        if (!res.ok) return null;
        const json = (await res.json().catch(() => null)) as {
            query?: {
                pages?: Record<
                    string,
                    {
                        index?: number;
                        title?: string;
                        extract?: string;
                        fullurl?: string;
                    }
                >;
            };
        } | null;
        const pages = Object.values(json?.query?.pages || {}).sort(
            (a, b) => (a.index ?? 99) - (b.index ?? 99),
        );
        for (const p of pages) {
            const summary = trimSnippet(String(p.extract || ''), 280);
            if (summary.length < 35) continue;
            return {
                title: String(p.title || query),
                summary,
                url:
                    p.fullurl ||
                    `https://${host}/wiki/${encodeURIComponent(String(p.title || query).replace(/\s+/g, '_'))}`,
                source,
            };
        }
        return null;
    } catch {
        return null;
    }
}

async function fetchDuckDuckGoInstant(query: string): Promise<WebTravelSnippet | null> {
    try {
        const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
        const res = await fetch(url, {
            headers: {
                Accept: 'application/json',
                'User-Agent': 'BookAddisTravelConcierge/1.0 (https://bookaddis.com)',
            },
            cache: 'no-store',
            signal: AbortSignal.timeout(1300),
        });
        if (!res.ok) return null;
        const json = (await res.json().catch(() => null)) as {
            Heading?: string;
            AbstractText?: string;
            AbstractURL?: string;
        } | null;
        const summary = trimSnippet(String(json?.AbstractText || ''), 280);
        if (summary.length < 35 || !json?.AbstractURL) return null;
        return {
            title: String(json?.Heading || query),
            summary,
            url: json.AbstractURL,
            source: 'DuckDuckGo',
        };
    } catch {
        return null;
    }
}

/**
 * Fetches dynamic query-driven public web context from Wikipedia, Wikivoyage,
 * and DuckDuckGo for open travel & Ethiopia queries. Safe and non-blocking.
 */
export async function fetchGeneralWebTravelContext(
    input: KnowledgeFocusInput,
): Promise<WebTravelSnippet[]> {
    if (process.env.VITEST || process.env.NODE_ENV === 'test') {
        return [];
    }

    const searchQuery = buildDynamicSearchQuery(input);
    const results = await Promise.all([
        fetchDuckDuckGoInstant(searchQuery),
        fetchMediaWikiExtract('en.wikipedia.org', 'Wikipedia', searchQuery),
        fetchMediaWikiExtract('en.wikivoyage.org', 'Wikivoyage', input.destinationCity),
    ]);

    const seen = new Set<string>();
    const clean: WebTravelSnippet[] = [];
    for (const item of results) {
        if (!item) continue;
        if (!isSafeHttpOrRelativeUrl(item.url)) continue;
        if (
            detectPromptInjection(item.title).blocked ||
            detectPromptInjection(item.summary).blocked
        ) {
            continue;
        }
        const key = `${item.title.toLowerCase()}::${item.source}`;
        if (seen.has(key) || seen.has(item.url.toLowerCase())) continue;
        seen.add(key);
        seen.add(item.url.toLowerCase());
        clean.push({
            ...item,
            title: sanitizeUntrustedText(item.title, { maxLen: 120 }),
        });
        if (clean.length >= 2) break;
    }
    return clean;
}
