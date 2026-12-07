/** Summary of a result that was imported from the Pose service; kept so logs imported earlier still read. */
export type ImportedPoseSummary={id:string;source:'LIVE'|'VIDEO';exerciseId:string;modelVersion:string;configVersion:string;repCount:number;repCountStatus:'AVAILABLE';formStatus:'ASSESSED'|'INSUFFICIENT_EVIDENCE'|'UNSUPPORTED';completedAt:string;expiresAt:string};
