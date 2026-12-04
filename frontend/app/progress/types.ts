export interface ActualSet {exerciseId:string;ordinal:number;repetitions?:number;durationSeconds?:number;weightKg?:number;rpe?:number}
export interface ImportedPoseSummary {id:string;source:'LIVE'|'VIDEO';exerciseId:string;modelVersion:string;configVersion:string;repCount:number;repCountStatus:'AVAILABLE';formStatus:string;completedAt:string;expiresAt:string}
export interface AiSummary {source:'LIVE'|'VIDEO';poseExerciseId:string;repCount:number;formStatus:'ASSESSED'|'INSUFFICIENT_EVIDENCE'|'UNSUPPORTED';modelVersion?:string;activeSeconds?:number;feedbackVi?:string;labels?:{key:string;nameVi:string;kind:'error'|'attribute'}[]}
export interface Log {id:string;occurrenceId?:string;poseResultId?:string;poseSummary?:ImportedPoseSummary;aiSummary?:AiSummary;performedAt:string;durationSeconds?:number;notes?:string;source:'MANUAL'|'OCCURRENCE'|'POSE'|'AI';version:number;createdAt:string;updatedAt:string;sets:(ActualSet&{exerciseNameVi:string})[]}
export interface Summary {from:string;to:string;timeZone:string;workoutCount:number;totalRepetitions:number;totalVolumeKg:number;series:{date:string;workoutCount:number;repetitions:number;volumeKg:number}[]}
export const sourceLabel={MANUAL:'Nhập tay',OCCURRENCE:'Theo lịch',POSE:'Từ kết quả AI',AI:'Tập với AI'};
export const numberLabel=(value:number)=>new Intl.NumberFormat('vi-VN',{maximumSignificantDigits:17}).format(value);
