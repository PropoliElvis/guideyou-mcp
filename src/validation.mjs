import { z } from "zod";
// The first item in a tour's ordered selection is its primary category.
export const tourCategories = {
    history: "History", culture: "Culture", architecture: "Architecture",
    "food-drink": "Food & Drink", nature: "Nature", religion: "Religion",
    art: "Art", nightlife: "Nightlife", "hidden-gems": "Hidden gems",
    museums: "Museums", photography: "Photography", adventure: "Adventure",
    "street-food": "Street food", shopping: "Shopping", entertainment: "Entertainment",
    "local-life": "Local life", "urban-legends": "Urban legends", "street-art": "Street art",
    shows: "Shows", "red-light-districts": "Red-light districts", nudity: "Nudity",
    "insider-tips": "Insider Tips", viewpoints: "Viewpoints / Rooftops",
};
export const categoryIds = Object.keys(tourCategories);
export const tourTextLimits = { title: 80, subtitle: 160, description: 3000 };
export const languageCodes = ("aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy " +
    "da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz " +
    "ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv " +
    "mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu " +
    "rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty " +
    "ug uk ur uz ve vi vo wa wo xh yi yo za zh zu yue fil").split(" ");
export const visitOptions = {
    times: ["Anytime", "Morning", "Afternoon", "Evening", "Night"],
    seasons: ["Year-round", "Spring", "Summer", "Autumn", "Winter", "Dry season", "Rainy season"],
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    audience: ["Everyone", "Solo travellers", "Couples", "Families with children", "Groups of friends",
        "Seniors", "First-time visitors", "Experienced travellers", "Photography enthusiasts",
        "Local residents", "Business travellers"],
};
export const accessOptions = {
    wheelchair: ["Unknown", "Accessible", "Partially accessible", "Not accessible"],
    difficulty: ["Easy", "Moderate", "Difficult"],
    terrain: ["Flat", "Stairs", "Steep slopes", "Uneven ground", "Unpaved paths"],
    facilities: ["Elevators available", "Accessible toilets", "Frequent resting places", "Suitable for strollers", "Indoor sections"],
    transport: ["Walking only", "Optional", "Required"],
    modes: ["Bus", "Metro", "Train", "Tram", "Ferry / boat", "Taxi / ride-hailing", "Bicycle", "Other"],
};
export const admissionOptions = ["Unknown", "No entrance fees", "Additional fees required", "Optional attractions only"];
export const equipmentOptions = ["Headphones", "Comfortable shoes", "Water", "Umbrella", "Sunscreen", "Rain jacket", "Power bank"];
export const practicalFields = ["Opening hours", "Recommended clothing", "Weather considerations", "Photography restrictions",
    "Local customs and etiquette", "Safety recommendations", "Other useful information"];
export function hasAdmission(value) {
    return value.admission === "Additional fees required" || value.admission === "Optional attractions only";
}
export function needsRide(details) {
    return details.transport === "Required" || details.transport === "Optional";
}
// Keep hidden fields while editing, but never save or display stale transport instructions.
export function cleanVisitDetails(details) {
    if (!details)
        return null;
    const next = { ...details };
    if (!needsRide(next)) {
        delete next.modes;
        delete next.transportNote;
        delete next.fare;
    }
    if (!next.modes?.includes("Other"))
        delete next.otherMode;
    if (!hasAdmission(next))
        delete next.fees;
    if (next.admission === "Optional attractions only" && next.fees) {
        next.fees = next.fees.map(fee => ({ ...fee, optional: true }));
    }
    return next;
}
export function audienceConflict(adultsOnly, details) {
    return adultsOnly && !!details?.audience.some(x => x === "Everyone" || x === "Families with children");
}
export const currencies = {
    USD: "US dollar", EUR: "Euro", THB: "Thai baht", CNY: "Chinese yuan",
    HKD: "Hong Kong dollar", GBP: "British pound", JPY: "Japanese yen",
    AUD: "Australian dollar", CAD: "Canadian dollar", SGD: "Singapore dollar",
    INR: "Indian rupee", KRW: "South Korean won", CHF: "Swiss franc",
};
export const currencyCodes = Object.keys(currencies);
export function isTicketLink(text) {
    try {
        const url = new URL(text);
        return /^https:\/\//i.test(text) && !!url.hostname && !url.username && !url.password;
    }
    catch {
        return false;
    }
}
const latitudeSchema = z.number().min(-90).max(90);
const longitudeSchema = z.number().min(-180).max(180);
const positiveIntegerSchema = z.number().int().positive();
const nonNegativeIntegerSchema = z.number().int().min(0);
const nullableTextSchema = z.string().trim().min(1).nullable();
const pointSchema = z.object({
    lat: latitudeSchema,
    lng: longitudeSchema,
    description: z.string().trim().min(1),
});
function choices(values, exclusive) {
    return z.array(z.string().refine(x => values.includes(x), "Unknown visit option"))
        .max(values.length)
        .refine(items => new Set(items).size === items.length, "Remove duplicate visit options")
        .refine(items => !exclusive || !items.includes(exclusive) || items.length === 1, "Choose a general or specific option");
}
const localCost = z.object({
    currency: z.custom(value => currencyCodes.some(code => code === value)),
    amount: z.number().int().positive().max(2147483647).nullable(),
    estimated: z.boolean(),
}).strict();
const admissionFee = localCost.extend({
    venue: z.string().trim().min(1).max(100),
    optional: z.boolean(),
    notes: z.string().trim().max(400),
    url: z.string().trim().max(2048).refine(x => !x || isTicketLink(x), "Use an HTTPS ticket link"),
});
const visitDetailsSchema = z.object({
    times: choices(visitOptions.times, "Anytime"),
    seasons: choices(visitOptions.seasons, "Year-round"),
    months: choices(visitOptions.months),
    audience: choices(visitOptions.audience, "Everyone"),
    tip: z.string().trim().max(240),
    admission: z.enum(admissionOptions).optional(),
    fees: z.array(admissionFee).max(50).optional(),
    fare: localCost.optional(),
    equipment: choices(equipmentOptions).optional(),
    otherEquipment: z.string().trim().max(240).optional(),
    practical: z.record(z.enum(practicalFields), z.string().trim().max(600)).optional(),
    wheelchair: z.string().refine(x => accessOptions.wheelchair.includes(x)).optional(),
    difficulty: z.string().refine(x => accessOptions.difficulty.includes(x)).optional(),
    terrain: choices(accessOptions.terrain).optional(),
    facilities: choices(accessOptions.facilities).optional(),
    accessNote: z.string().trim().max(400).optional(),
    transport: z.string().refine(x => accessOptions.transport.includes(x)).optional(),
    modes: choices(accessOptions.modes).optional(),
    otherMode: z.string().trim().max(60).optional(),
    transportNote: z.string().trim().max(400).optional(),
}).strict().refine(v => !v.months.length || !v.seasons.includes("Year-round"), "Choose specific months or year-round").refine(v => v.admission !== "Additional fees required" || !v.fees?.length || v.fees.some(f => !f.optional), "Mark at least one fee as required or choose optional attractions only").transform(cleanVisitDetails);
export const createTourBodySchema = z.object({
    draftId: z.string().uuid().optional(),
    creatorProfileId: z.string().uuid(),
    cityId: z.string().uuid(),
    title: z.string().trim().min(1).max(tourTextLimits.title),
    description: z.string().trim().min(1).max(tourTextLimits.description),
    subtitle: z.string().trim().max(tourTextLimits.subtitle).nullable().optional(),
    originalLanguage: z.string().refine(code => languageCodes.includes(code), "Choose a supported language").nullable().optional(),
    categories: z.array(z.string().refine(key => categoryIds.some(c => c === key), "Unknown category"))
        .max(3).refine(items => new Set(items).size === items.length, "Choose distinct categories").optional(),
    visitDetails: visitDetailsSchema.nullable().optional(),
    adultsOnly: z.boolean().optional(),
    highlightsSummary: nullableTextSchema.optional(),
    durationMinutes: positiveIntegerSchema.optional(),
    distanceMeters: nonNegativeIntegerSchema.optional(),
    meetingPoint: pointSchema.optional(),
    startPoint: pointSchema.optional(),
    endPoint: pointSchema.optional(),
    priceUsdCents: nonNegativeIntegerSchema.max(2147483647).optional(),
});
