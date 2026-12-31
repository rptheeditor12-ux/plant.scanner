const LANGUAGES = { en: "English", ta: "Tamil", hi: "Hindi", te: "Telugu", kn: "Kannada", ml: "Malayalam", bn: "Bengali", mr: "Marathi", gu: "Gujarati" };
// gemini-2.5-flash is deprecated; override with the GEMINI_MODEL env variable if needed
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const FIELDS = ["commonName", "scientificName", "soilType", "fertilizer", "growingSeason", "wateringGuide"];

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST" });
  if (!process.env.GEMINI_API_KEY) return res.status(500).json({ error: "GEMINI_API_KEY is not set" });

  const { image, language = "en" } = req.body || {};
  const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(image || "");
  if (!match || !LANGUAGES[language]) return res.status(400).json({ error: "Invalid image or language" });

  const prompt = `You are a botanist advising home gardeners and farmers in India.
Identify the plant in the photo. Write every value in ${LANGUAGES[language]}, except scientificName, which stays in Latin.
soilType: best Indian soil type. fertilizer: nutrients and fertilizer with practical guidance.
growingSeason: best season and months in India. wateringGuide: how often and how much.
Keep each value to 1-3 short sentences. If unsure of the species, say so in commonName.
If there is no plant, set isPlant to false and leave the other values empty.`;

  const properties = { isPlant: { type: "BOOLEAN" } };
  FIELDS.forEach((f) => (properties[f] = { type: "STRING" }));

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ parts: [{ inline_data: { mime_type: match[1], data: match[2] } }, { text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: { type: "OBJECT", properties, required: ["isPlant", ...FIELDS] },
          },
        }),
      }
    );
    const body = await response.json();
    if (!response.ok) {
      console.error("Gemini error:", response.status, body.error?.message);
      return res.status(502).json({ error: "Gemini request failed" });
    }
    const text = (body.candidates?.[0]?.content?.parts || [])
      .filter((p) => !p.thought)
      .map((p) => p.text || "")
      .join("");
    return res.status(200).json(JSON.parse(text));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Identification failed" });
  }
};
