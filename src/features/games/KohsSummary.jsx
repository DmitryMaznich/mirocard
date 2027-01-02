import {useState} from 'react';
import {useUiTranslation} from '@/shared/i18n/useUiTranslation';
import {kohsSummary} from './kohsEngine';

// Where a difference starts to mean something — our own rule of thumb, not a norm (docs/games-kohs.md).
const SAME_SPEED=1.25,FEW_EXTRA=.1,MANY_EXTRA=.5;

// What the adult sees behind the PIN: how the child builds, in words first, then the numbers.
export default function KohsSummary({progress,onClear,onBack}) {
  const {t,language}=useUiTranslation();
  const [asking,setAsking]=useState(false);
  const {alone,helped,rows,slower,extra}=kohsSummary(progress);
  const number=(value,digits=1)=>new Intl.NumberFormat(language,{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value);
  const speed=item=>item?<>{number(item.seconds)} <small>({item.count})</small></>:<span aria-label={t('kohs.summary.absent')}>–</span>;
  const linesText=!slower?t('kohs.summary.linesWait')
    :t(slower.times<SAME_SPEED?'kohs.summary.linesSame':'kohs.summary.linesSlower',{size:slower.size,times:number(slower.times)});
  const extraText=extra&&t(extra.share<=FEW_EXTRA?'kohs.summary.extraFew':extra.share>=MANY_EXTRA?'kohs.summary.extraMany':'kohs.summary.extraSome',{size:extra.size});
  return <div className="games-overlay"><section className="games-dialog fifteen-dialog fifteen-dialog--start kohs-summary" role="dialog" aria-modal="true" aria-labelledby="kohs-summary-title">
    <div className="fifteen-dialog-body">
      <h2 id="kohs-summary-title">{t('kohs.summary.open')}</h2>
      {!alone&&!helped?<p>{t('kohs.summary.empty')}</p>:<>
        <p>{t('kohs.summary.total',{alone,helped})}</p>
        <ul className="kohs-summary__words"><li>{linesText}</li>{extraText&&<li>{extraText}</li>}</ul>
        {rows.length>0&&<><table>
          <caption>{t('kohs.summary.caption')}</caption>
          <thead><tr>{['board','lines','ticks','none','extra'].map(key=><th key={key} scope="col">{t(`kohs.summary.${key}`)}</th>)}</tr></thead>
          <tbody>{rows.map(row=><tr key={row.size}><th scope="row">{row.size} × {row.size}</th><td>{speed(row.lines)}</td><td>{speed(row.ticks)}</td><td>{speed(row.none)}</td><td>{number(row.extra,0)}</td></tr>)}</tbody>
        </table>
        <p className="kohs-note">{t('kohs.summary.how')}</p></>}
        <p className="kohs-note">{t('kohs.summary.note')}</p>
        {asking?<div className="kohs-summary__ask" role="group" aria-label={t('kohs.summary.clearAsk')}>
          <strong>{t('kohs.summary.clearAsk')}</strong>
          <button type="button" className="games-secondary" onClick={()=>{setAsking(false);onClear();}}>{t('kohs.summary.clearYes')}</button>
          <button type="button" className="games-secondary" autoFocus onClick={()=>setAsking(false)}>{t('kohs.summary.clearNo')}</button>
        </div>:<button type="button" className="games-secondary" onClick={()=>setAsking(true)}>{t('kohs.summary.clear')}</button>}
      </>}
    </div>
    <div className="games-dialog-actions"><button className="games-primary" onClick={onBack}>{t('kohs.summary.back')}</button></div>
  </section></div>;
}
