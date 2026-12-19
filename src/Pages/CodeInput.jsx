import { useState } from 'react'
import {analyzeCode} from '../Services/claudeApi'
export default function CodeInput() {

    const [code,setcode]= useState("");
    const [result,setResult]= useState("");
    const [loading, setLoading] = useState(false);

   const handleAnalize = async () => {
  setLoading(true);
   console.log(import.meta.env.VITE_GROQ_API_KEY);
  const result = await analyzeCode(code);
  setResult(result);
  setLoading(false);
};

  

    
    return(
        <>
<div style={{ maxWidth: "800px", margin: "40px auto", padding: "0 20px" }}>
        <div className='row g-1'>
          
            <div className='col-lg-8'>
                <label> Enter you text:</label>
               <textarea
  value={code}
  onChange={(e) => setcode(e.target.value)}
  placeholder="Paste your code here..."
  style={{
    width: "100%",
    height: "300px",
    fontFamily: "monospace",
    fontSize: "14px",
    padding: "12px",
    boxSizing: "border-box",
    border: "1px solid #ccc",
    borderRadius: "6px"
  }}
/>
               <button onClick={handleAnalize} disabled={loading}>
  {loading ? "Analyzing..." : "Analyze"}
</button>


{result && (
  <div style={{
    marginTop: "20px",
    padding: "16px",
    background: "#f6f8fa",
    borderRadius: "6px",
    border: "1px solid #e1e4e8",
    fontFamily: "sans-serif",
    fontSize: "14px",
    lineHeight: "1.6",
    whiteSpace: "pre-wrap",
    textAlign: "left"
  }}>
    {result}
  </div>
)}              

            </div>
        </div>
        </div>
        </>
    )
}
