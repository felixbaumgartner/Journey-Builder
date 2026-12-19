// Sample workspace data for an online travel agency (OTA). All figures are illustrative sample data.

export type FieldType = 'string' | 'number' | 'boolean' | 'date' | 'enum' | 'currency';

export interface AttrDef { key: string; label: string; type: FieldType; options?: string[]; group: string; example?: string }
export interface EventProp { key: string; label: string; type: FieldType; options?: string[] }
export interface EventDef { key: string; label: string; group: string; props: EventProp[]; volume: number; desc: string }

export const ATTRIBUTES: AttrDef[] = [
  { key: 'first_name', label: 'First name', type: 'string', group: 'Profile', example: 'Maya' },
  { key: 'last_name', label: 'Last name', type: 'string', group: 'Profile', example: 'Chen' },
  { key: 'email', label: 'Email', type: 'string', group: 'Profile', example: 'maya@example.com' },
  { key: 'phone', label: 'Phone', type: 'string', group: 'Profile', example: '+44 7700 900123' },
  { key: 'country', label: 'Home country', type: 'enum', group: 'Profile', options: ['United Kingdom', 'Germany', 'France', 'Netherlands', 'United States', 'Spain', 'Italy', 'India', 'Japan', 'Brazil', 'Australia'], example: 'United Kingdom' },
  { key: 'home_city', label: 'Home city', type: 'string', group: 'Profile', example: 'London' },
  { key: 'language', label: 'Language', type: 'enum', group: 'Profile', options: ['en', 'de', 'fr', 'es', 'nl', 'it', 'pt', 'ja', 'hi'], example: 'en' },
  { key: 'currency', label: 'Preferred currency', type: 'enum', group: 'Profile', options: ['EUR', 'GBP', 'USD', 'INR', 'JPY', 'BRL', 'AUD'], example: 'GBP' },
  { key: 'birthday', label: 'Birthday', type: 'date', group: 'Profile', example: '1991-03-14' },
  { key: 'signup_date', label: 'Sign-up date', type: 'date', group: 'Profile', example: '2023-06-02' },
  { key: 'loyalty_tier', label: 'Loyalty tier', type: 'enum', group: 'Loyalty', options: ['None', 'Level 1', 'Level 2', 'Level 3'], example: 'Level 2' },
  { key: 'loyalty_points', label: 'Loyalty points', type: 'number', group: 'Loyalty', example: '4200' },
  { key: 'lifetime_bookings', label: 'Lifetime bookings', type: 'number', group: 'Booking history', example: '7' },
  { key: 'lifetime_value', label: 'Lifetime value', type: 'currency', group: 'Booking history', example: '3480' },
  { key: 'avg_booking_value', label: 'Average booking value', type: 'currency', group: 'Booking history', example: '497' },
  { key: 'days_since_last_booking', label: 'Days since last booking', type: 'number', group: 'Booking history', example: '41' },
  { key: 'last_booking_city', label: 'Last booked city', type: 'string', group: 'Booking history', example: 'Lisbon' },
  { key: 'has_upcoming_trip', label: 'Has upcoming trip', type: 'boolean', group: 'Trip', example: 'true' },
  { key: 'next_check_in_date', label: 'Next check-in date', type: 'date', group: 'Trip', example: '2027-01-21' },
  { key: 'next_check_out_date', label: 'Next check-out date', type: 'date', group: 'Trip', example: '2027-01-25' },
  { key: 'next_trip_city', label: 'Next trip city', type: 'string', group: 'Trip', example: 'Lisbon' },
  { key: 'next_trip_has_flight', label: 'Next trip includes flight', type: 'boolean', group: 'Trip', example: 'false' },
  { key: 'next_trip_has_car', label: 'Next trip includes car', type: 'boolean', group: 'Trip', example: 'false' },
  { key: 'pay_at_property', label: 'Pay-later booking', type: 'boolean', group: 'Trip', example: 'false' },
  { key: 'last_search_destination', label: 'Last searched destination', type: 'string', group: 'Intent', example: 'Barcelona' },
  { key: 'last_viewed_property', label: 'Last viewed property', type: 'string', group: 'Intent', example: 'Casa Azul Boutique Hotel' },
  { key: 'wishlist_count', label: 'Wishlist items', type: 'number', group: 'Intent', example: '3' },
  { key: 'travel_persona', label: 'Travel persona', type: 'enum', group: 'Intent', options: ['Business', 'Family', 'Couple', 'Solo', 'Group'], example: 'Couple' },
  { key: 'preferred_property_type', label: 'Preferred property type', type: 'enum', group: 'Intent', options: ['Hotel', 'Apartment', 'Villa', 'Resort', 'Hostel', 'B&B'], example: 'Hotel' },
  { key: 'price_sensitivity', label: 'Price sensitivity', type: 'enum', group: 'Intent', options: ['Low', 'Medium', 'High'], example: 'Medium' },
  { key: 'email_opt_in', label: 'Email marketing opt-in', type: 'boolean', group: 'Consent', example: 'true' },
  { key: 'push_enabled', label: 'Push enabled', type: 'boolean', group: 'Consent', example: 'true' },
  { key: 'sms_opt_in', label: 'SMS opt-in', type: 'boolean', group: 'Consent', example: 'false' },
  { key: 'whatsapp_opt_in', label: 'WhatsApp opt-in', type: 'boolean', group: 'Consent', example: 'true' },
  { key: 'app_installed', label: 'App installed', type: 'boolean', group: 'Device', example: 'true' },
  { key: 'device_os', label: 'Primary device OS', type: 'enum', group: 'Device', options: ['iOS', 'Android', 'Web'], example: 'iOS' },
  { key: 'timezone', label: 'Time zone', type: 'string', group: 'Device', example: 'Europe/London' },
];

/** Fields the platform supplies at send time. Part of the tracking plan alongside ATTRIBUTES and EVENTS. */
export const SYSTEM_FIELDS = [
  { key: 'user_id', label: 'Traveler ID', always: true },
  { key: 'short_link', label: 'Tracked short link', always: true },
  { key: 'journey_name', label: 'Journey name', always: true },
  { key: 'booking_id', label: 'Booking ID of the upcoming or triggering booking', always: false },
  { key: 'property_name', label: 'Property of the upcoming or triggering booking', always: false },
  { key: 'days_until_check_in', label: 'Days until the next check-in', always: false },
];

export const PREDICTIVE = [
  { key: 'booking_propensity', label: 'Booking propensity (next 14 days)', buckets: ['High', 'Medium', 'Low'] },
  { key: 'churn_risk', label: 'Churn risk (90 days)', buckets: ['High', 'Medium', 'Low'] },
  { key: 'cancellation_risk', label: 'Cancellation risk', buckets: ['High', 'Medium', 'Low'] },
  { key: 'predicted_ltv', label: 'Predicted 12-month value', buckets: ['Top 10%', 'Next 40%', 'Bottom 50%'] },
  { key: 'upsell_affinity', label: 'Ancillary upsell affinity', buckets: ['High', 'Medium', 'Low'] },
];

const P = (key: string, label: string, type: FieldType = 'string', options?: string[]): EventProp => ({ key, label, type, options });

export const EVENTS: EventDef[] = [
  { key: 'search_performed', label: 'Search performed', group: 'Discovery', volume: 1840000, desc: 'Traveler ran an accommodation search', props: [P('destination', 'Destination'), P('check_in', 'Check-in', 'date'), P('nights', 'Nights', 'number'), P('guests', 'Guests', 'number'), P('rooms', 'Rooms', 'number'), P('platform', 'Platform', 'enum', ['iOS', 'Android', 'Web'])] },
  { key: 'property_viewed', label: 'Property viewed', group: 'Discovery', volume: 960000, desc: 'Traveler opened a property page', props: [P('property_name', 'Property'), P('city', 'City'), P('star_rating', 'Star rating', 'number'), P('price_per_night', 'Price per night', 'currency'), P('review_score', 'Review score', 'number')] },
  { key: 'wishlist_added', label: 'Added to wishlist', group: 'Discovery', volume: 121000, desc: 'Property saved to a wishlist', props: [P('property_name', 'Property'), P('city', 'City'), P('price_per_night', 'Price per night', 'currency')] },
  { key: 'price_dropped', label: 'Price dropped on saved property', group: 'Discovery', volume: 38000, desc: 'Price of a wishlist / viewed property fell', props: [P('property_name', 'Property'), P('city', 'City'), P('old_price', 'Old price', 'currency'), P('new_price', 'New price', 'currency'), P('drop_pct', 'Drop %', 'number')] },
  { key: 'booking_started', label: 'Checkout started', group: 'Booking', volume: 210000, desc: 'Traveler entered the booking flow', props: [P('property_name', 'Property'), P('city', 'City'), P('total_price', 'Total price', 'currency'), P('nights', 'Nights', 'number')] },
  { key: 'booking_abandoned', label: 'Checkout abandoned', group: 'Booking', volume: 132000, desc: 'Booking flow left without confirming (30 min idle)', props: [P('step', 'Abandoned at step', 'enum', ['Room selection', 'Guest details', 'Payment']), P('property_name', 'Property'), P('city', 'City'), P('total_price', 'Total price', 'currency')] },
  { key: 'booking_confirmed', label: 'Booking confirmed', group: 'Booking', volume: 78000, desc: 'Reservation confirmed', props: [P('booking_id', 'Booking ID'), P('property_name', 'Property'), P('city', 'City'), P('country', 'Country'), P('check_in', 'Check-in', 'date'), P('nights', 'Nights', 'number'), P('total_price', 'Total price', 'currency'), P('travel_purpose', 'Purpose', 'enum', ['Leisure', 'Business']), P('property_type', 'Property type', 'enum', ['Hotel', 'Apartment', 'Villa', 'Resort', 'Hostel', 'B&B']), P('refundable', 'Free cancellation', 'boolean')] },
  { key: 'booking_modified', label: 'Booking modified', group: 'Booking', volume: 9100, desc: 'Dates, guests or room changed', props: [P('booking_id', 'Booking ID'), P('change_type', 'Change', 'enum', ['Dates', 'Guests', 'Room'])] },
  { key: 'booking_cancelled', label: 'Booking cancelled', group: 'Booking', volume: 14200, desc: 'Reservation cancelled', props: [P('booking_id', 'Booking ID'), P('city', 'City'), P('reason', 'Reason', 'enum', ['Change of plans', 'Found cheaper', 'Travel restrictions', 'Other']), P('refund_amount', 'Refund', 'currency')] },
  { key: 'payment_failed', label: 'Payment failed', group: 'Booking', volume: 4300, desc: 'Scheduled or upfront payment failed', props: [P('booking_id', 'Booking ID'), P('amount', 'Amount', 'currency'), P('reason', 'Reason')] },
  { key: 'flight_booked', label: 'Flight booked', group: 'Cross-sell', volume: 21000, desc: 'Flight purchased', props: [P('origin', 'Origin'), P('destination', 'Destination'), P('depart_date', 'Departure', 'date'), P('has_hotel', 'Hotel in same trip', 'boolean')] },
  { key: 'car_booked', label: 'Car rental booked', group: 'Cross-sell', volume: 8800, desc: 'Car rental purchased', props: [P('city', 'City')] },
  { key: 'attraction_booked', label: 'Attraction booked', group: 'Cross-sell', volume: 12500, desc: 'Tour or ticket purchased', props: [P('city', 'City'), P('category', 'Category')] },
  { key: 'taxi_booked', label: 'Airport taxi booked', group: 'Cross-sell', volume: 6400, desc: 'Airport transfer purchased', props: [P('city', 'City')] },
  { key: 'checked_in', label: 'Checked in', group: 'Trip', volume: 61000, desc: 'Guest checked in at the property', props: [P('city', 'City'), P('property_name', 'Property')] },
  { key: 'checked_out', label: 'Checked out', group: 'Trip', volume: 59000, desc: 'Guest checked out', props: [P('city', 'City'), P('property_name', 'Property')] },
  { key: 'geofence_entered', label: 'Arrived at location', group: 'Trip', volume: 33000, desc: 'Device entered a geofence', props: [P('place', 'Place'), P('place_type', 'Place type', 'enum', ['Airport', 'City centre', 'Property', 'Train station'])] },
  { key: 'review_submitted', label: 'Review submitted', group: 'Post-trip', volume: 27000, desc: 'Guest reviewed the stay', props: [P('score', 'Score', 'number'), P('property_name', 'Property')] },
  { key: 'account_created', label: 'Account created', group: 'Lifecycle', volume: 44000, desc: 'New account registered', props: [P('signup_source', 'Source', 'enum', ['Web', 'iOS', 'Android', 'Partner'])] },
  { key: 'app_installed', label: 'App installed', group: 'Lifecycle', volume: 31000, desc: 'First app open after install', props: [P('platform', 'Platform', 'enum', ['iOS', 'Android'])] },
  { key: 'app_opened', label: 'App opened', group: 'Lifecycle', volume: 1250000, desc: 'App session started', props: [P('platform', 'Platform', 'enum', ['iOS', 'Android'])] },
  { key: 'loyalty_tier_changed', label: 'Loyalty tier changed', group: 'Lifecycle', volume: 5200, desc: 'Traveler moved tier', props: [P('old_tier', 'Old tier'), P('new_tier', 'New tier', 'enum', ['Level 1', 'Level 2', 'Level 3'])] },
  { key: 'email_clicked', label: 'Email clicked', group: 'Engagement', volume: 410000, desc: 'Link clicked in any email', props: [P('campaign', 'Campaign')] },
  { key: 'push_opened', label: 'Push opened', group: 'Engagement', volume: 280000, desc: 'Push notification opened', props: [P('campaign', 'Campaign')] },
  { key: 'unsubscribed', label: 'Unsubscribed', group: 'Engagement', volume: 6100, desc: 'Opted out of a channel', props: [P('channel', 'Channel', 'enum', ['Email', 'SMS', 'Push', 'WhatsApp'])] },
  { key: 'support_ticket_created', label: 'Support ticket created', group: 'Service', volume: 7300, desc: 'Customer contacted support', props: [P('topic', 'Topic', 'enum', ['Payment', 'Cancellation', 'Property issue', 'Other'])] },
];

const SAMPLE_PROPS: Record<string, any> = { destination: 'Lisbon', city: 'Lisbon', country: 'Portugal', property_name: 'Casa Azul Boutique Hotel', place: 'Lisbon Airport', step: 'Payment', reason: 'Change of plans', origin: 'London', campaign: 'Winter deals', category: 'Walking tour', topic: 'Payment', booking_id: 'BK-48213077', old_tier: 'Level 1', new_tier: 'Level 2', change_type: 'Dates' };
/** Example properties of an event, used to preview and test `event.*` personalisation. One value per property in the tracking plan. */
export function sampleEvent(eventKey: string, p?: { attrs: Record<string, any> }): Record<string, any> {
  const ev = EVENTS.find(e => e.key === eventKey); const out: Record<string, any> = {};
  for (const pr of ev?.props || []) {
    const own = p?.attrs?.[pr.key];
    out[pr.key] = pr.key === 'property_name' && own ? own : pr.key === 'city' && p?.attrs?.next_trip_city ? p.attrs.next_trip_city
      : pr.key in SAMPLE_PROPS ? SAMPLE_PROPS[pr.key] : pr.options ? pr.options[0] : pr.type === 'number' ? (/pct/.test(pr.key) ? 18 : /score/.test(pr.key) ? 8.9 : /rating/.test(pr.key) ? 4 : 2) : pr.type === 'currency' ? (/old/.test(pr.key) ? 157 : /new|night/.test(pr.key) ? 129 : 612) : pr.type === 'boolean' ? true : pr.type === 'date' ? '2027-01-21' : 'Sample';
  }
  return out;
}

export const SEGMENTS = [
  { id: 'seg_all', name: 'All reachable travelers', size: 4820000, desc: 'Every profile with at least one reachable channel' },
  { id: 'seg_active', name: 'Active bookers (12 mo)', size: 1310000, desc: 'Booked at least once in the last 12 months' },
  { id: 'seg_lapsed', name: 'Lapsed 12+ months', size: 920000, desc: 'Last booking more than 12 months ago' },
  { id: 'seg_hv', name: 'High-value travelers', size: 186000, desc: 'Lifetime value above €2,000' },
  { id: 'seg_business', name: 'Business travelers', size: 240000, desc: 'Majority of trips flagged business' },
  { id: 'seg_family', name: 'Families', size: 410000, desc: 'Booked for 2+ adults and children' },
  { id: 'seg_upcoming', name: 'Upcoming trip (next 30 days)', size: 162000, desc: 'Confirmed check-in within 30 days' },
  { id: 'seg_app_nopush', name: 'App users without push', size: 330000, desc: 'App installed, push permission not granted' },
  { id: 'seg_new', name: 'New sign-ups (7 days)', size: 31000, desc: 'Account created in the last 7 days' },
  { id: 'seg_l2', name: 'Loyalty Level 2+', size: 540000, desc: 'Loyalty tier Level 2 or Level 3' },
  { id: 'seg_wishlist', name: 'Wishlist owners', size: 280000, desc: 'At least one saved property' },
  { id: 'seg_eu_news', name: 'EU newsletter subscribers', size: 1720000, desc: 'Email opt-in, EU residence' },
  { id: 'seg_internal', name: 'Internal test users', size: 42, desc: 'Staff seed list for QA' },
  { id: 'seg_suppress', name: 'Global suppression list', size: 18400, desc: 'Complaints, legal holds, fraud flags' },
];

export const SUBSCRIPTION_GROUPS = ['Marketing — Deals & inspiration', 'Marketing — Price alerts', 'Trip updates (transactional)', 'Loyalty programme news', 'Surveys & reviews'];
export const LOCALES = [
  { code: 'en', label: 'English' }, { code: 'de', label: 'Deutsch' }, { code: 'fr', label: 'Français' }, { code: 'es', label: 'Español' },
  { code: 'nl', label: 'Nederlands' }, { code: 'it', label: 'Italiano' }, { code: 'pt', label: 'Português' }, { code: 'ja', label: '日本語' }, { code: 'hi', label: 'हिन्दी' },
];
export const TIMEZONES = ["Traveler's local time zone", 'Destination time zone (upcoming trip)', 'UTC', 'Europe/London', 'Europe/Amsterdam', 'America/New_York', 'America/Los_Angeles', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];

export const TOKENS = [
  { group: 'Traveler', items: ['first_name', 'last_name', 'loyalty_tier', 'loyalty_points', 'home_city', 'currency'] },
  { group: 'Trip', items: ['next_trip_city', 'next_check_in_date', 'next_check_out_date', 'booking_id', 'property_name', 'days_until_check_in'] },
  { group: 'Intent', items: ['last_search_destination', 'last_viewed_property', 'wishlist_count'] },
  { group: 'Trigger event', items: ['event.property_name', 'event.city', 'event.total_price', 'event.new_price', 'event.drop_pct', 'event.step'] },
  { group: 'Journey context', items: ['context.voucher_code', 'context.weather.summary', 'context.points_awarded'] },
];

export const AD_PLATFORMS = ['Google Ads (Customer Match)', 'Meta (Custom Audiences)', 'TikTok Ads', 'Microsoft Ads', 'Snapchat'];
export const RECO_STRATEGIES = [
  'Similar to last viewed property', 'Trending in searched destination', 'Price drops on wishlist', 'Next-trip ancillaries (taxi, car, attractions)',
  'Destinations like past trips', 'Deals of the day near home city', 'Best value for travel persona',
];
export const VOUCHER_POOLS = ['WINBACK15 — 15% off next stay', 'APPFIRST10 — 10% first app booking', 'BDAY20 — €20 birthday credit', 'TAXI5 — €5 off airport taxi', 'SAVE-STAY — free cancellation upgrade'];

export interface TestProfile { id: string; name: string; initials: string; color: string; summary: string; attrs: Record<string, any>; segments: string[]; predictive: Record<string, string>; events: { at: number; key: string; props?: Record<string, any> }[] }

export const TEST_PROFILES: TestProfile[] = [
  {
    id: 'tp1', name: 'Maya Chen', initials: 'MC', color: '#2554e8', summary: 'Couple traveler from London, Level 2, abandoned a Lisbon checkout',
    attrs: { first_name: 'Maya', last_name: 'Chen', email: 'maya.chen@example.com', country: 'United Kingdom', home_city: 'London', language: 'en', currency: 'GBP', loyalty_tier: 'Level 2', loyalty_points: 4200, lifetime_bookings: 7, lifetime_value: 3480, avg_booking_value: 497, days_since_last_booking: 41, last_booking_city: 'Porto', has_upcoming_trip: true, next_check_in_date: '2027-01-21', next_check_out_date: '2027-01-25', next_trip_city: 'Lisbon', next_trip_has_flight: false, next_trip_has_car: false, pay_at_property: false, last_search_destination: 'Lisbon', last_viewed_property: 'Casa Azul Boutique Hotel', wishlist_count: 3, travel_persona: 'Couple', preferred_property_type: 'Hotel', price_sensitivity: 'Medium', email_opt_in: true, push_enabled: true, sms_opt_in: false, whatsapp_opt_in: true, app_installed: true, device_os: 'iOS', birthday: '1991-03-14', property_name: 'Casa Azul Boutique Hotel', booking_id: 'BK-48213077' },
    segments: ['seg_all', 'seg_active', 'seg_l2', 'seg_wishlist', 'seg_eu_news', 'seg_upcoming'], predictive: { booking_propensity: 'High', churn_risk: 'Low', cancellation_risk: 'Medium', predicted_ltv: 'Next 40%', upsell_affinity: 'High' },
    events: [{ at: 1, key: 'email_clicked' }, { at: 26, key: 'booking_confirmed', props: { city: 'Lisbon', total_price: 612 } }, { at: 72, key: 'taxi_booked' }],
  },
  {
    id: 'tp2', name: 'Jonas Weber', initials: 'JW', color: '#0b7a5c', summary: 'Business traveler from Munich, books last minute, no app',
    attrs: { first_name: 'Jonas', last_name: 'Weber', email: 'jonas.weber@example.com', country: 'Germany', home_city: 'Munich', language: 'de', currency: 'EUR', loyalty_tier: 'Level 3', loyalty_points: 12800, lifetime_bookings: 31, lifetime_value: 9120, avg_booking_value: 294, days_since_last_booking: 9, last_booking_city: 'Hamburg', has_upcoming_trip: true, next_check_in_date: '2026-12-29', next_trip_city: 'Amsterdam', next_trip_has_flight: true, next_trip_has_car: false, pay_at_property: true, last_search_destination: 'Amsterdam', last_viewed_property: 'Canal View Business Hotel', wishlist_count: 0, travel_persona: 'Business', preferred_property_type: 'Hotel', price_sensitivity: 'Low', email_opt_in: true, push_enabled: false, sms_opt_in: true, whatsapp_opt_in: false, app_installed: false, device_os: 'Web', property_name: 'Canal View Business Hotel', booking_id: 'BK-48177420' },
    segments: ['seg_all', 'seg_active', 'seg_hv', 'seg_business', 'seg_l2', 'seg_eu_news', 'seg_upcoming'], predictive: { booking_propensity: 'High', churn_risk: 'Low', cancellation_risk: 'Low', predicted_ltv: 'Top 10%', upsell_affinity: 'Low' },
    events: [{ at: 3, key: 'booking_confirmed', props: { city: 'Amsterdam', total_price: 388 } }],
  },
  {
    id: 'tp3', name: 'Priya Nair', initials: 'PN', color: '#b23a0b', summary: 'Family planner from Bengaluru, price sensitive, browsing Goa villas',
    attrs: { first_name: 'Priya', last_name: 'Nair', email: 'priya.nair@example.com', country: 'India', home_city: 'Bengaluru', language: 'en', currency: 'INR', loyalty_tier: 'Level 1', loyalty_points: 600, lifetime_bookings: 2, lifetime_value: 410, avg_booking_value: 205, days_since_last_booking: 210, last_booking_city: 'Mysuru', has_upcoming_trip: false, last_search_destination: 'Goa', last_viewed_property: 'Palm Grove Family Villa', wishlist_count: 5, travel_persona: 'Family', preferred_property_type: 'Villa', price_sensitivity: 'High', email_opt_in: true, push_enabled: true, sms_opt_in: true, whatsapp_opt_in: true, app_installed: true, device_os: 'Android', property_name: 'Palm Grove Family Villa' },
    segments: ['seg_all', 'seg_family', 'seg_wishlist'], predictive: { booking_propensity: 'Medium', churn_risk: 'Medium', cancellation_risk: 'Low', predicted_ltv: 'Next 40%', upsell_affinity: 'Medium' },
    events: [{ at: 50, key: 'price_dropped', props: { property_name: 'Palm Grove Family Villa', drop_pct: 18 } }, { at: 52, key: 'booking_confirmed', props: { city: 'Goa', total_price: 540 } }],
  },
  {
    id: 'tp4', name: 'Lucas Martin', initials: 'LM', color: '#7c3aed', summary: 'Lapsed solo traveler from Lyon, 19 months since last stay',
    attrs: { first_name: 'Lucas', last_name: 'Martin', email: 'lucas.martin@example.com', country: 'France', home_city: 'Lyon', language: 'fr', currency: 'EUR', loyalty_tier: 'Level 1', loyalty_points: 150, lifetime_bookings: 3, lifetime_value: 620, avg_booking_value: 207, days_since_last_booking: 580, last_booking_city: 'Nice', has_upcoming_trip: false, last_search_destination: 'Marseille', wishlist_count: 1, travel_persona: 'Solo', preferred_property_type: 'Hostel', price_sensitivity: 'High', email_opt_in: true, push_enabled: false, sms_opt_in: false, whatsapp_opt_in: false, app_installed: false, device_os: 'Web' },
    segments: ['seg_all', 'seg_lapsed', 'seg_eu_news'], predictive: { booking_propensity: 'Low', churn_risk: 'High', cancellation_risk: 'Low', predicted_ltv: 'Bottom 50%', upsell_affinity: 'Low' },
    events: [],
  },
  {
    id: 'tp5', name: 'Sofia Rossi', initials: 'SR', color: '#c2255c', summary: 'New sign-up from Milan via iOS app, no bookings yet',
    attrs: { first_name: 'Sofia', last_name: 'Rossi', email: 'sofia.rossi@example.com', country: 'Italy', home_city: 'Milan', language: 'it', currency: 'EUR', loyalty_tier: 'None', loyalty_points: 0, lifetime_bookings: 0, lifetime_value: 0, days_since_last_booking: null, has_upcoming_trip: false, last_search_destination: 'Santorini', last_viewed_property: 'Caldera Suites', wishlist_count: 2, travel_persona: 'Couple', preferred_property_type: 'Resort', price_sensitivity: 'Low', email_opt_in: true, push_enabled: true, sms_opt_in: false, whatsapp_opt_in: false, app_installed: true, device_os: 'iOS' },
    segments: ['seg_all', 'seg_new', 'seg_wishlist', 'seg_eu_news'], predictive: { booking_propensity: 'Medium', churn_risk: 'Medium', cancellation_risk: 'Low', predicted_ltv: 'Next 40%', upsell_affinity: 'Medium' },
    events: [{ at: 20, key: 'push_opened' }, { at: 96, key: 'booking_confirmed', props: { city: 'Santorini', total_price: 1240 } }],
  },
];

export const TEAM = [
  { id: 'u1', name: 'You', initials: 'YO', color: '#2554e8', role: 'Lifecycle manager' },
  { id: 'u2', name: 'Elena Kovač', initials: 'EK', color: '#0b7a5c', role: 'CRM lead · approver' },
  { id: 'u3', name: 'Tom Okafor', initials: 'TO', color: '#b23a0b', role: 'Copywriter' },
  { id: 'u4', name: 'Aiko Tanaka', initials: 'AT', color: '#7c3aed', role: 'Data analyst' },
];

export const fmt = (n: number) => {
  if (n == null || isNaN(n)) return '—';
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.0+$/, '') + 'M';
  if (Math.abs(n) >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'k';
  return Math.round(n).toLocaleString('en-US');
};
export const pct = (n: number, d = 1) => (isFinite(n) ? (n * 100).toFixed(d) + '%' : '—');
export const money = (n: number) => '€' + (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.abs(n) >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : Math.round(n).toLocaleString('en-US'));
export const attrLabel = (k: string) => ATTRIBUTES.find(a => a.key === k)?.label || PREDICTIVE.find(p => p.key === k)?.label || k;
export const eventLabel = (k: string) => EVENTS.find(e => e.key === k)?.label || k || '—';
export const segName = (id: string) => SEGMENTS.find(s => s.id === id)?.name || '—';
