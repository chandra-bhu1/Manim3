import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Send } from 'lucide-react';
import Latex from 'react-latex-next';

// The backend URL is configured in the .env file (VITE_BACKEND_URL)
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:8080";

interface ChatMessage {
    id: string;
    sender: 'user' | 'bot';
    text?: string;
    imageUrl?: string;
    timestamp: string;
    isThinking?: boolean;
    videoUrl?: string; // Add video URL for steps that have videos
}

function ChatThreadPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const { message, imagePreview, requestId: initialRequestId, error } = location.state || {};

    const [chatMessages, setChatMessages] = React.useState<ChatMessage[]>([]);
    const [requestId, setRequestId] = React.useState<string | null>(initialRequestId || null);

    // --- State for Follow-up Chat ---
    const [originalVisionText, setOriginalVisionText] = React.useState<string>('');
    const [lastAnswer, setLastAnswer] = React.useState<string>('');
    const [userFollowup, setUserFollowup] = React.useState('');
    const [followupHistory, setFollowupHistory] = React.useState<ChatMessage[]>([]);

    // --- State for Video Rendering ---
    const [videoRenderStatus, setVideoRenderStatus] = React.useState<string>('');
    const [renderedVideos, setRenderedVideos] = React.useState<string[]>([]);
    const [pendingVideoAssociation, setPendingVideoAssociation] = React.useState(false);

    const visionTextShownRef = React.useRef(false);

    // Effect to associate videos after chat messages have been updated
    React.useEffect(() => {
        if (pendingVideoAssociation && renderedVideos.length > 0) {
            associateVideosWithSteps(renderedVideos);
            setPendingVideoAssociation(false);
        }
    }, [pendingVideoAssociation, renderedVideos, chatMessages]);
    
    // Additional effect to specifically handle Step 1 if it was missed
    React.useEffect(() => {
        if (renderedVideos.length > 0 && chatMessages.length > 0) {
            // Check if Step 1 message exists but doesn't have a video
            const step1Message = chatMessages.find(msg => 
                msg.sender === 'bot' && 
                msg.text?.startsWith('STEP 1:') && 
                !msg.videoUrl
            );
            
            if (step1Message) {
                // Try multiple approaches to find Step 1 video
                let step1Video = renderedVideos.find(video => video.includes('_step_1.mp4'));
                
                // If not found, try a more flexible search
                if (!step1Video) {
                    step1Video = renderedVideos.find(video => 
                        video.includes('step_1') || video.includes('step1')
                    );
                }
                
                if (step1Video) {
                    // Update Step 1 message with video
                    setChatMessages(prev => prev.map(msg => {
                        if (msg.id === step1Message.id) {
                            return { ...msg, videoUrl: `${BACKEND_URL}${step1Video}` };
                        }
                        return msg;
                    }));
                }
            }
        }
    }, [chatMessages, renderedVideos]);

    // ---- INITIAL IMAGE UPLOAD AND POLLING ----
    React.useEffect(() => {
        if (!imagePreview && !requestId && !error) return;
        let abortPolling = false;

        const appendChatMessage = (newMsg: ChatMessage) => {
            setChatMessages(msgs => [...msgs, newMsg]);
        };

        const uploadAndPoll = async (imageFile: File | string) => {
            let fileToUpload: File | null = null;
            if (typeof imageFile === "string" && imageFile.startsWith("data:")) {
                const res = await fetch(imageFile);
                const blob = await res.blob();
                fileToUpload = new File([blob], "upload.png", { type: blob.type });
            } else if (imageFile instanceof File) {
                fileToUpload = imageFile;
            }

            if (!fileToUpload) {
                alert("❌ Unsupported image format.");
                return;
            }

            const formData = new FormData();
            formData.append("image", fileToUpload);

            try {
                const resp = await fetch(`${BACKEND_URL}/chain`, { method: "POST", body: formData });
                const data = await resp.json();

                if (data.request_id) {
                    setRequestId(data.request_id);
                    pollForResult(data.request_id);
                } else {
                    setChatMessages(prev => prev.filter(m => !m.isThinking));
                    appendChatMessage({ id: 'bot-error-upload', sender: 'bot', text: `❌ Upload error: ${data.detail || "Unknown error"}`, timestamp: new Date().toLocaleTimeString() });
                }
            } catch (error) {
                setChatMessages(prev => prev.filter(m => !m.isThinking));
                appendChatMessage({ id: `bot-error-network-${Date.now()}-${Math.random()}`, sender: 'bot', text: `❌ Network error: ${(error as Error).message}`, timestamp: new Date().toLocaleTimeString() });
            }
        };

        const pollForResult = async (reqId: string) => {
            let done = false;
            while (!done && !abortPolling) {
                try {
                    const resp = await fetch(`${BACKEND_URL}/chain/result/${reqId}`);
                    if (!resp.ok) throw new Error(`Server responded with ${resp.status}`);
                    const data = await resp.json();

                    // Only update the UI if the status is meaningful
                    if (data.status === 'vision_done' && !visionTextShownRef.current) {
                        // Remove the old "thinking" message and add the new ones
                        setChatMessages(prev => prev.filter(m => !m.isThinking));
                        appendChatMessage({ id: `bot-thinking-2-${reqId}`, sender: 'bot', text: 'Now solving the problem...', isThinking: true, timestamp: new Date().toLocaleTimeString() });
                        setOriginalVisionText(data.extracted_text);
                        visionTextShownRef.current = true;
                    } else if (data.status === 'completed') {
                        // Remove the old "thinking" message
                        setChatMessages(prev => prev.filter(m => !m.isThinking));

                        // ✅ Parse final answer into structured steps
                        const stepRegex = /STEP \d+:[\s\S]*?(?=\nSTEP \d+:|\nFINAL ANSWER:|$)/g;
                        const finalAnswerRegex = /FINAL ANSWER:[\s\S]*/;
                        
                        // Extract steps
                        const stepMatches = data.final_answer.match(stepRegex) || [];
                        const finalAnswerMatch = data.final_answer.match(finalAnswerRegex);
                        
                        // Create step messages with potential video associations
                        const stepMessages: ChatMessage[] = [];
                        stepMatches.forEach((step: string, index: number) => {
                            const cleanedStep = step.trim();
                            if (cleanedStep) {
                                stepMessages.push({
                                    id: `bot-step-${reqId}-${index}`,
                                    sender: 'bot',
                                    text: cleanedStep,
                                    timestamp: new Date().toLocaleTimeString(),
                                });
                            }
                        });
                        
                        // Add final answer if it exists
                        if (finalAnswerMatch && finalAnswerMatch[0]) {
                            const cleanedFinal = finalAnswerMatch[0].trim();
                            if (cleanedFinal) {
                                stepMessages.push({
                                    id: `bot-final-${reqId}`,
                                    sender: 'bot',
                                    text: cleanedFinal,
                                    timestamp: new Date().toLocaleTimeString(),
                                });
                            }
                        }
                        
                        // Set all messages at once - replace any existing step messages
                        setChatMessages(prev => {
                            // Filter out any existing step messages
                            const filteredMessages = prev.filter(msg => !msg.id.startsWith(`bot-step-${reqId}`) && !msg.id.startsWith(`bot-final-${reqId}`));
                            // Add the new step messages
                            return [...filteredMessages, ...stepMessages];
                        });

                        // Generate Manim scripts for each step
                        generateManimScripts(reqId, data.final_answer);

                        setLastAnswer(data.final_answer);
                        if (!originalVisionText) setOriginalVisionText(data.vision_text);
                        
                        // Fetch rendered videos after adding step messages
                        fetchRenderedVideos();
                        
                        done = true;
                    } else if (data.status === 'error') {
                        // Remove the old "thinking" message and add the error
                        setChatMessages(prev => prev.filter(m => !m.isThinking));
                        appendChatMessage({ id: `bot-error-${reqId}-${Date.now()}-${Math.random()}`, sender: 'bot', text: `❌ ${data.error_message || "An error occurred."}`, timestamp: new Date().toLocaleTimeString() });
                        done = true;
                    }
                    // If still "processing", leave the animation

                } catch (error) {
                    setChatMessages(prev => prev.filter(m => !m.isThinking));
                    appendChatMessage({ id: `bot-error-poll-${Date.now()}-${Math.random()}`, sender: 'bot', text: `❌ Polling error: ${(error as Error).message}`, timestamp: new Date().toLocaleTimeString() });
                    done = true;
                }
                if (!done) await new Promise(resolve => setTimeout(resolve, 2000));
            }
        };

        // Initialize chat messages
        const initialMessages: ChatMessage[] = [
            { id: 'user-initial', sender: 'user', text: message, imageUrl: imagePreview, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
            { id: 'bot-thinking-1', sender: 'bot', text: "Let's understand the problem...", isThinking: true, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
        ];

        // Handle error case
        if (error) {
            initialMessages[1] = { id: 'bot-error-initial', sender: 'bot', text: `❌ ${error}`, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
            setChatMessages(initialMessages);
            return;
        }

        setChatMessages(initialMessages);

        // Start polling if we have a request ID, otherwise upload and get one
        if (requestId) {
            pollForResult(requestId);
            // Videos will be fetched after step messages are added in pollForResult
        } else {
            uploadAndPoll(imagePreview);
        }

        return () => { abortPolling = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [imagePreview, requestId, error]);

    // ---- FOLLOW-UP CHAT FUNCTIONALITY ----
    const handleSendFollowup = async () => {
        const question = userFollowup.trim();
        if (!question || !lastAnswer) return;

        const newHistory: ChatMessage[] = [
            ...followupHistory,
            { id: `user-fup-${Date.now()}`, sender: 'user', text: question, timestamp: new Date().toLocaleTimeString() },
            { id: `bot-fup-thinking-${Date.now()}`, sender: 'bot', text: "Thinking...", isThinking: true, timestamp: new Date().toLocaleTimeString() }
        ];
        setFollowupHistory(newHistory);
        setUserFollowup('');

        try {
            const resp = await fetch(`${BACKEND_URL}/chat/followup`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    original_vision_text: originalVisionText,
                    last_answer: lastAnswer,
                    user_followup: question
                })
            });
            const data = await resp.json();

            if (!resp.ok) throw new Error(data.detail || "Follow-up request failed");
            
            const finalAnswer: ChatMessage = { id: `bot-fup-${Date.now()}`, sender: 'bot', text: data.answer, timestamp: new Date().toLocaleTimeString() };
            setFollowupHistory(prev => [...prev.filter(msg => !msg.isThinking), finalAnswer]);
            setLastAnswer(data.answer); // Update last answer for continued conversation

        } catch (e) {
            setFollowupHistory(prev => [...prev.filter(msg => !msg.isThinking), {id: `bot-fup-error-${Date.now()}`, sender: 'bot', text: `❌ Error: ${e instanceof Error ? e.message : String(e)}`, timestamp: new Date().toLocaleTimeString()}]);
        }
    };

    const isFinalAnswerShown = !!lastAnswer;

    // ---- MANIM SCRIPT GENERATION ----
    const generateManimScripts = async (reqId: string, finalAnswer: string) => {
        try {
            const response = await fetch(`${BACKEND_URL}/manim/generate/${reqId}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
            });
            
            if (!response.ok) {
                console.error("Failed to generate Manim scripts");
                return;
            }
            
            const data = await response.json();
            console.log("Manim scripts generated:", data.scripts);
        } catch (error) {
            console.error("Error generating Manim scripts:", error);
        }
    };

    // ---- VIDEO RENDERING ----
    const handleRenderVideos = async () => {
        if (!requestId) return;
        
        setVideoRenderStatus('Rendering videos...');
        
        try {
            const response = await fetch(`${BACKEND_URL}/videos/render/${requestId}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
            });
            
            const data = await response.json();
            
            if (!response.ok) {
                // Handle specific error cases
                if (data.detail && data.detail.includes("LaTeX")) {
                    setVideoRenderStatus(`LaTeX Error: ${data.detail}`);
                } else {
                    setVideoRenderStatus(`Error: ${data.detail || 'Failed to render videos'}`);
                }
                return;
            }
            
            setVideoRenderStatus(data.message);
            // Fetch the newly rendered videos
            fetchRenderedVideos();
        } catch (error) {
            setVideoRenderStatus(`Error: ${error instanceof Error ? error.message : 'Failed to render videos'}`);
        }
    };

    const fetchRenderedVideos = async () => {
        if (!requestId) return;
        
        try {
            const response = await fetch(`${BACKEND_URL}/videos/rendered/${requestId}`);
            const data = await response.json();
            
            if (response.ok && data.videos) {
                setRenderedVideos(data.videos);
                // Mark that we need to associate videos with chat messages
                setPendingVideoAssociation(true);
            }
        } catch (error) {
            console.error("Error fetching rendered videos:", error);
        }
    };
    
    const associateVideosWithSteps = (videos: string[]) => {
        console.log("associateVideosWithSteps called with videos:", videos);
        console.log("Current chat messages:", chatMessages);
        
        // Create a map of step numbers to video URLs
        const videoMap: Record<number, string> = {};
        videos.forEach(videoUrl => {
            // Extract step number from URL (e.g., request_123_step_1.mp4 -> step 1)
            const match = videoUrl.match(/_step_(\d+)\.mp4/);
            if (match) {
                const stepNumber = parseInt(match[1], 10);
                videoMap[stepNumber] = videoUrl;
                console.log(`Mapped step ${stepNumber} to video:`, videoUrl);
            }
        });
        
        console.log("Video map:", videoMap);
        
        // Update chat messages to include video URLs
        setChatMessages(prevMessages => {
            const updatedMessages = prevMessages.map(msg => {
                // Check if this is a step message
                if (msg.sender === 'bot' && msg.text?.startsWith('STEP')) {
                    // Extract step number from the text (e.g., "STEP 1: ..." -> step 1)
                    const textMatch = msg.text.match(/STEP\s+(\d+):/);
                    if (textMatch) {
                        const stepNumber = parseInt(textMatch[1], 10);
                        const videoUrl = videoMap[stepNumber];
                        console.log(`Processing step ${stepNumber}:`, { 
                            messageId: msg.id, 
                            text: msg.text.substring(0, 50) + "...", 
                            videoUrl,
                            hasVideo: !!videoUrl
                        });
                        if (videoUrl) {
                            return { ...msg, videoUrl: `${BACKEND_URL}${videoUrl}` };
                        }
                    }
                }
                return msg;
            });
            console.log("Updated messages:", updatedMessages);
            return updatedMessages;
        });
    };

    // ---- RENDER ----
    return (
        <div className="min-h-screen bg-gradient-to-br from-black via-gray-900 to-black text-white flex flex-col">
            <header className="flex items-center justify-between p-4 border-b border-gray-700/50">
                <button onClick={() => navigate('/')}><ArrowLeft size={20} /></button>
                <h1 className="text-lg font-medium">Chat Thread</h1>
                <div />
            </header>

            <main className="flex-1 p-4">
                <div className="flex flex-col lg:flex-row gap-6 w-full max-w-7xl">
                    {/* Left Column - Text Chat */}
                    <div className="flex-1 max-w-3xl">
                        <div className="space-y-4">
                        {chatMessages.map((msg) => (
                            <div key={`initial-${msg.id}`} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                                <div className={`max-w-full w-full ${msg.sender === 'user' ? 'rounded-br-none' : 'rounded-bl-none'} chatbox-outline`}>
                                    {msg.sender === 'bot' && msg.text && msg.text.startsWith('STEP') && msg.videoUrl ? (
                                        // Render step with video side by side
                                        <div className="flex flex-col md:flex-row gap-4 p-4">
                                            <div className="flex-1">
                                                <div className="chatbox-content text-base">
                                                    <Latex>{msg.text}</Latex>
                                                </div>
                                            </div>
                                            <div className="flex-1">
                                                <video 
                                                    src={msg.videoUrl} 
                                                    controls 
                                                    className="w-full rounded-lg"
                                                    style={{ maxHeight: '300px' }}
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        // Render regular message
                                        <div className="max-w-2xl p-4 rounded-lg text-white">
                                            {msg.imageUrl && <img src={msg.imageUrl} alt="Attached" className={`max-w-full h-auto rounded-md mb-2 ${msg.sender === 'user' ? 'float-right ml-4' : 'float-left mr-4'}`} />}
                                            {msg.text && (
                                                <div className="chatbox-content text-base">
                                                    {msg.isThinking ? (
                                                        <span className="flex items-center">
                                                            <span className="thinking-text">{msg.text}</span>
                                                            <span className="clean-spinner ml-2"></span>
                                                        </span>
                                                    ) : (
                                                        <Latex>{msg.text}</Latex>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                    <div className="p-4">
                                        <span className="block text-right text-sm text-gray-300">{msg.timestamp}</span>
                                    </div>
                                </div>
                            </div>
                        ))}
                        </div>
                    </div>
                    
                    {/* Right Column - Additional Content */}
                    <div className="w-full lg:w-1/3">
                        <div className="sticky top-4 space-y-4 max-w-md">
                            {/* Manim Scripts Section */}
                            <div className="mt-6 p-4 bg-gray-800/50 rounded-lg border border-gray-700/50">
                                <h3 className="text-lg font-medium mb-2">Animation Scripts</h3>
                                <p className="text-gray-300 text-sm mb-3">
                                    Manim Python scripts have been generated for each step of the solution. 
                                    These scripts can be used to create educational animations.
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    <button 
                                        onClick={() => window.open(`${BACKEND_URL}/manim/scripts/${requestId}`, '_blank')}
                                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors text-sm"
                                    >
                                        View Generated Scripts
                                    </button>
                                    <button 
                                        onClick={handleRenderVideos}
                                        className="px-4 py-2 bg-purple-600 hover:bg-purple-700 rounded-lg transition-colors text-sm"
                                    >
                                        Render Videos
                                    </button>
                                </div>
                                
                                {/* Video rendering status */}
                                {videoRenderStatus && (
                                    <div className="mt-3 p-2 bg-gray-700/50 rounded text-sm">
                                        <p className={videoRenderStatus.includes('successfully') ? 'text-green-400' : 'text-yellow-400'}>
                                            {videoRenderStatus}
                                        </p>
                                    </div>
                                )}
                                
                                {/* Rendered videos list */}
                                {renderedVideos.length > 0 && (
                                    <div className="mt-4">
                                        <h4 className="font-medium mb-2">Rendered Videos:</h4>
                                        <div className="space-y-2">
                                            {renderedVideos.map((video, index) => (
                                                <div key={index} className="flex items-center justify-between p-2 bg-gray-700/30 rounded">
                                                    <span className="text-sm">Step {index + 1}</span>
                                                    <button 
                                                        onClick={() => window.open(`${BACKEND_URL}${video}`, '_blank')}
                                                        className="px-3 py-1 bg-green-600 hover:bg-green-700 rounded text-xs"
                                                    >
                                                        View Video
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
                
                {isFinalAnswerShown && (
                    <>
                        <div key="followup-separator" className="mt-6 border-t border-gray-600/30" />
                        {followupHistory.map((msg) => (
                            <div key={`followup-${msg.id}`} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                                <div className={`max-w-2xl p-4 rounded-lg text-white ${msg.sender === 'user' ? 'rounded-br-none' : 'rounded-bl-none'} chatbox-outline`}>
                                    {msg.imageUrl && <img src={msg.imageUrl} alt="Attached" className={`max-w-full h-auto rounded-md mb-2 ${msg.sender === 'user' ? 'float-right ml-4' : 'float-left mr-4'}`} />}
                                    {msg.text && (
                                        <div className="text-base whitespace-pre-wrap break-words">
                                            {msg.isThinking ? (
                                                <span className="flex items-center">
                                                    <span className="thinking-text">{msg.text}</span>
                                                    <span className="clean-spinner ml-2"></span>
                                                </span>
                                            ) : (
                                                <Latex>{msg.text}</Latex>
                                            )}
                                        </div>
                                    )}
                                    <span className="block text-right text-sm text-gray-300 mt-1">{msg.timestamp}</span>
                                </div>
                            </div>
                        ))}
                    </>
                )}
            </main>
            
            {isFinalAnswerShown && (
                <div className="p-4 border-t border-gray-700/50">
                     <div className="relative flex items-end p-2 bg-gray-800/80 rounded-2xl border border-gray-600/50">
                        <textarea
                            value={userFollowup}
                            onChange={e => setUserFollowup(e.target.value)}
                            placeholder="Ask a follow-up question..."
                            onKeyPress={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendFollowup(); } }}
                            className="w-full bg-transparent text-white placeholder-gray-400 resize-none focus:outline-none min-h-[24px] max-h-32 pl-2 text-base"
                            rows={1}
                        />
                        <button onClick={handleSendFollowup} disabled={!userFollowup.trim()} className="flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-lg transition-colors bg-white text-black disabled:bg-gray-700 disabled:text-gray-400">
                            <Send size={18} />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

export default ChatThreadPage;
