/** Questions and answers for the home page, and for search engines. Every answer has to be true of what is built. */
export const questions = (onSale: boolean): [string, string][] => [
  ["Who is PropertyOS for?", "Independent landlords, landlords with several properties, and small property management teams in the UK."],
  ["What happens when my trial ends?", onSale ? "You choose a plan to carry on. If you don't, your account becomes read-only. Nothing is deleted and nothing is charged." : "Plans can't be bought yet, so you can carry on using your account. We will tell you before that changes, and nothing is charged without you choosing a plan."],
  ["Do tenants and contractors need to install anything?", "No. Both portals open in a phone's browser. You invite people by email, and it costs them nothing."],
  ["What can tenants and contractors see?", "Tenants see their own home, their own reports and the updates you share. Contractors see the jobs you give them, and the full address only once they accept. Neither sees your finances, your notes or anyone else's details."],
  ["Is the AI coordinator really AI?", "It follows fixed rules that look for words in a tenant's message. It is not a trained model, and no message is sent to an AI company. It can be wrong, which is why you confirm or change every suggestion."],
  ["Does it decide which repairs are urgent?", "No. It suggests an urgency and explains why, and you decide. It does not give safety advice. Where there is a risk to life, tenants should always call the emergency services or the gas emergency line."],
  ["Will it keep me compliant?", "It reminds you before gas safety records, electrical reports and insurance run out. You remain responsible for meeting your legal duties as a landlord."],
  ["Does PropertyOS pay my contractors?", "No. You pay from your own bank and record the payment here. PropertyOS keeps track of invoices, but it is not an accounting system and does not file tax returns."],
  ["Can I take my data with me?", "Yes. Download everything at any time as a ZIP file with spreadsheets, your documents and your photos. You can also close your account yourself."],
];
