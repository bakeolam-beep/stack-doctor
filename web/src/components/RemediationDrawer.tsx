import { REMEDIATIONS } from '@/lib/remediations';

export function RemediationDrawer({
headerName,
onClose,
}: {
headerName: string | null;
onClose: () => void;
}) {
if (!headerName) return null;

const fix = REMEDIATIONS[headerName.toLowerCase()];

return (
<>
{/* Backdrop */}

<div className="fixed inset-0 bg-black/50 z-40 transition-opacity" onClick={onClose} />
{/* Drawer */}

<div className="fixed right-0 top-0 h-full w-[480px] bg-bg-elevated border-l border-border-subtle z-50 shadow-2xl flex flex-col transform transition-transform duration-300 ease-out"> <div className="flex items-center justify-between px-6 py-4 border-b border-border-subtle"> <h2 className="font-mono text-sm text-text-primary uppercase tracking-wider"> Remediation: {headerName} </h2> <button onClick={onClose} className="text-text-tertiary hover:text-text-primary text-xl leading-none" > &times; </button> </div> <div className="p-6 overflow-y-auto space-y-6 flex-1"> {!fix ? ( <p className="font-mono text-xs text-text-secondary"> No automated remediation snippet available for this header. </p> ) : ( <> <div className="space-y-1"> <span className="font-mono text-[10px] uppercase text-status-fail tracking-wider">Risk Level</span> <p className="font-sans text-sm text-text-primary">{fix.risk}</p> </div> <div className="space-y-1"> <span className="font-mono text-[10px] uppercase text-text-tertiary tracking-wider">Nginx Configuration</span> <pre className="bg-bg-base border border-border-subtle rounded p-3 overflow-x-auto"> <code className="font-mono text-xs text-status-pass">{fix.nginx}</code> </pre> </div> <div className="space-y-1"> <span className="font-mono text-[10px] uppercase text-text-tertiary tracking-wider">Caddy Configuration</span> <pre className="bg-bg-base border border-border-subtle rounded p-3 overflow-x-auto"> <code className="font-mono text-xs text-status-pass">{fix.caddy}</code> </pre> </div> <div className="space-y-1"> <span className="font-mono text-[10px] uppercase text-text-tertiary tracking-wider">Cloudflare Configuration</span> <p className="font-sans text-sm text-text-secondary bg-bg-base border border-border-subtle rounded p-3"> {fix.cloudflare} </p> </div> </> )} </div> </div> </> ); }
