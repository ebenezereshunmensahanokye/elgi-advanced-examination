const CONFIG = PropertiesService.getScriptProperties();
const HEADERS = [
  "Submitted", "Name", "Gmail", "Course ID", "Excel", "HTML", "Total",
  "Percentage", "Outcome", "Submission type"
];

/**
 * Web app entry point. Keep credentials and examination configuration in
 * Apps Script > Project Settings > Script properties, never in the website.
 */
function doPost(e) {
  try {
    const request = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (request.action === "adminDashboard") return adminDashboard_(request);
    if (request.candidate && request.answers) return submitExam_(request);
    return json_({ success: false, message: "Unsupported request." });
  } catch (error) {
    console.error(error);
    return json_({ success: false, message: "The request could not be completed." });
  }
}

function adminDashboard_(request) {
  const expectedHash = requiredProperty_("ADMIN_PASSWORD_SHA256");
  const actualHash = sha256_(String(request.adminPassword || ""));
  if (!constantTimeEqual_(actualHash, expectedHash.toLowerCase())) {
    return json_({ success: false, message: "Invalid administrator password." });
  }

  const sheet = recordsSheet_();
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return json_({ success: true, records: [] });

  const headers = values[0].map(normalizeHeader_);
  const records = values.slice(1).filter(row => row.some(value => value !== ""))
    .map(row => ({
      submittedAt: valueFor_(row, headers, ["submitted", "submittedat"]),
      name: valueFor_(row, headers, ["name", "candidate"]),
      gmail: valueFor_(row, headers, ["gmail", "email"]),
      course: valueFor_(row, headers, ["courseid", "course"]),
      excel: valueFor_(row, headers, ["excel"]),
      html: valueFor_(row, headers, ["html"]),
      total: valueFor_(row, headers, ["total"]),
      percentage: valueFor_(row, headers, ["percentage", "percent"]),
      outcome: valueFor_(row, headers, ["outcome", "result"]),
      submissionType: valueFor_(row, headers, ["submissiontype", "submission"])
    }));
  return json_({ success: true, records: records });
}

function submitExam_(request) {
  const key = JSON.parse(requiredProperty_("ANSWER_KEY_JSON"));
  const ids = Object.keys(key);
  if (ids.length !== 50 || ids.some(id => !key[id] || !["Excel", "HTML"].includes(key[id].subject) || !Number.isInteger(key[id].answer))) {
    throw new Error("ANSWER_KEY_JSON must define all 50 question IDs, subject, and zero-based answer index.");
  }

  const candidate = request.candidate || {};
  const email = String(candidate.gmail || "").trim();
  if (!candidate.name || !candidate.date || !candidate.course || !/^[^\s@]+@gmail\.com$/i.test(email)) {
    throw new Error("Candidate details are incomplete or invalid.");
  }

  let excel = 0;
  let html = 0;
  ids.forEach(id => {
    if (Number(request.answers[id]) === key[id].answer) {
      if (key[id].subject === "Excel") excel++;
      else html++;
    }
  });
  const total = excel + html;
  const percentage = Math.round(total * 100 / 50);
  const passPercent = Number(requiredProperty_("PASS_PERCENT"));
  if (!Number.isFinite(passPercent) || passPercent < 0 || passPercent > 100) {
    throw new Error("PASS_PERCENT must be configured from 0 to 100.");
  }
  const outcome = percentage >= passPercent ? "PASS" : "FAIL";
  const submittedAt = request.submittedAt || new Date().toISOString();
  const submissionType = request.autoSubmitted ? "Automatic" : "Manual";
  recordsSheet_().appendRow([
    submittedAt, safeCell_(candidate.name), email, safeCell_(candidate.course),
    excel, html, total, percentage, outcome, submissionType
  ]);

  const result = { success: true, submittedAt, name: candidate.name, gmail: email,
    course: candidate.course, excel, html, total, percentage, outcome, submissionType };
  try {
    MailApp.sendEmail({
      to: email,
      subject: "E-Learning Group Institute examination result",
      body: "Hello " + candidate.name + ",\n\nYour examination result is " + total + "/50 (" + percentage + "%).\n" +
        "Microsoft Excel: " + excel + "/25\nHTML: " + html + "/25\nOutcome: " + outcome + "\n\n" +
        "Submitted: " + submittedAt
    });
  } catch (mailError) {
    console.error("Result email delivery failed: " + mailError);
  }
  return json_(result);
}

function recordsSheet_() {
  const spreadsheet = SpreadsheetApp.openById(requiredProperty_("SPREADSHEET_ID"));
  const name = requiredProperty_("RECORDS_SHEET_NAME");
  let sheet = spreadsheet.getSheetByName(name);
  if (!sheet) sheet = spreadsheet.insertSheet(name);
  if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
  return sheet;
}

function requiredProperty_(name) {
  const value = CONFIG.getProperty(name);
  if (!value) throw new Error("Missing required Apps Script property: " + name);
  return value;
}

function sha256_(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8)
    .map(byte => (byte + 256).toString(16).slice(-2)).join("");
}

function constantTimeEqual_(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

function normalizeHeader_(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function valueFor_(row, headers, aliases) {
  const index = headers.findIndex(header => aliases.includes(header));
  const value = index < 0 ? "" : row[index];
  return value instanceof Date ? value.toISOString() : value;
}

function safeCell_(value) {
  const text = String(value);
  return /^[=+@-]/.test(text) ? "'" + text : text;
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Run from the Apps Script editor after temporarily adding ADMIN_PASSWORD in
 * Script properties. This stores only its SHA-256 digest; then remove the
 * temporary ADMIN_PASSWORD property. */
function hashTemporaryAdminPassword() {
  const password = requiredProperty_("ADMIN_PASSWORD");
  CONFIG.setProperty("ADMIN_PASSWORD_SHA256", sha256_(password));
  CONFIG.deleteProperty("ADMIN_PASSWORD");
}
