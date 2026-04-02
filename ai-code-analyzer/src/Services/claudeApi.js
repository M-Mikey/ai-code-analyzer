export async function analyzeCode(code) {
  const response = await fetch(
   
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${import.meta.env.VITE_GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          {
            role: "user",
            content: `Analyze this code and provide feedback:\n\n${code}`
          }
        ]
      })
    }
  );
  const data = await response.json();
  return data.choices[0].message.content;
}