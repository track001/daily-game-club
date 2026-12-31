const types={
 'Game Club session observed':['Session observed','Session','session'],
 'dgc_profiles insert':['Created a profile','Profile','profile'],
 'dgc_profiles update':['Updated profile','Profile','profile'],
 'dgc_profiles delete':['Removed profile','Profile','profile'],
 'dgc_results insert':['Saved a game result','Results','result'],
 'dgc_results update':['Updated a game result','Results','result'],
 'dgc_results delete':['Deleted a game result','Results','result'],
 'dgc_shares insert':['Created a score share link','Sharing','share'],
 'dgc_shares delete':['Revoked a score share link','Sharing','share'],
 'dgc_requests insert':['Submitted a request','Support','support'],
 'dgc_requests update':['Updated a request','Support','support'],
 'dgc_request_replies insert':['Sent a support reply','Support','support'],
};
export function auditAction(type){const [label,category,tone]=types[type]||['Database activity','Other','other'];return {label,category,tone}}
export function auditPerson(e){return e.actor_name||e.username||'Account without a profile'}
export function auditSearch(e,games){return [auditPerson(e),e.username,e.email,e.user_id,e.session_ip,e.browser,e.device,e.time_zone,auditAction(e.event_type).label,auditAction(e.event_type).category,e.action_detail,games.find(g=>g.id===e.game_id)?.name,e.game_id,e.puzzle_date].filter(Boolean).join(' ').toLowerCase()}
