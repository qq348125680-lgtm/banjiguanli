/**
 * Presentation-layer scope for staged rollouts.
 *
 * This is NOT authorization: the Supabase RLS/RPC server must still enforce
 * all permissions and record invariants. An explicit opt-in per optional
 * module prevents the existing global attendance write acknowledgement from
 * accidentally enabling unrelated, unaccepted business features.
 *
 * @param {{baseWriteAllowed:boolean,caseOptIn?:boolean,guardianOptIn?:boolean}} input
 */
export function rcWriteScope({baseWriteAllowed,caseOptIn=false,guardianOptIn=false}){
 return {
  attendance:Boolean(baseWriteAllowed),
  cases:Boolean(baseWriteAllowed&&caseOptIn),
  guardians:Boolean(baseWriteAllowed&&guardianOptIn)
 };
}
