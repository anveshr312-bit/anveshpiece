"use client";

import React from "react";
import ThousandSunnyCanvas from "./ThousandSunnyCanvas";
import { SHIP_STATES } from "./ShipStateManager";

export default function SideBySideDebug({ onClose }: { onClose: () => void }) {
    return (
        <div className="fixed inset-0 z-[9999] bg-black flex flex-col">
            <div className="flex justify-between items-center p-4 bg-gray-900 border-b border-gray-800">
                <h2 className="text-white font-mono text-xl">Ship Framing Debug: Voyage vs Arsenal</h2>
                <button 
                    onClick={onClose}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded font-mono text-sm transition-colors"
                >
                    Close Debug View
                </button>
            </div>
            
            <div className="flex-1 flex flex-row">
                {/* Left Side: VOYAGE (Hero) */}
                <div className="flex-1 relative border-r border-gray-800 flex justify-center items-center overflow-hidden">
                    <div className="absolute top-4 left-4 z-10 bg-black/80 px-4 py-2 rounded border border-gray-700">
                        <h3 className="text-blue-400 font-mono text-sm font-bold mb-1">VOYAGE (Hero State)</h3>
                        <p className="text-gray-400 font-mono text-xs max-w-xs">
                            The original framing. Ship is ~35-40% of viewport.
                        </p>
                    </div>
                    {/* Render the canvas directly but constrained to this half of the screen */}
                    <div className="absolute inset-0">
                        <ThousandSunnyCanvas forcedConfig={SHIP_STATES.hero} />
                    </div>
                </div>

                {/* Right Side: ARSENAL */}
                <div className="flex-1 relative flex justify-center items-center overflow-hidden">
                    <div className="absolute top-4 left-4 z-10 bg-black/80 px-4 py-2 rounded border border-gray-700">
                        <h3 className="text-green-400 font-mono text-sm font-bold mb-1">ARSENAL (Boarding State)</h3>
                        <p className="text-gray-400 font-mono text-xs max-w-xs">
                            Camera approach effect. Ship should be ~60-70% of viewport, slightly right-weighted, NO CLIPPING.
                        </p>
                    </div>
                    {/* Render the canvas directly but constrained to this half of the screen */}
                    <div className="absolute inset-0">
                        <ThousandSunnyCanvas forcedConfig={SHIP_STATES.arsenal} />
                    </div>
                </div>
            </div>
        </div>
    );
}
