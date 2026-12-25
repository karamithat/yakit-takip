import React, { useState } from 'react';
import { Download, Pencil, Plus, Printer, Trash2, X } from 'lucide-react';
import { fmtDate, localToday, money, num } from './data';
import { categories, csv, installments, parseCents, report } from './expenses';
import './expenses.css';

const emptyFilters = {start:'', end:'', category:'', search:''};
const price = cents => money(cents / 100);

function download(records) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv(records)], {type:'text/csv;charset=utf-8'}));
  link.download = 'arac-giderleri-' + localToday() + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function DateField({label, ...props}) {
  return <label className="date-field">{label}<span className="date-input-clip">
    <input type="date" {...props}/>
  </span></label>;
}

function Category({all, ...props}) {
  return <label>Kategori<select {...props}>
    {all && <option value="">Tüm kategoriler</option>}
    {categories.map(c => <option key={c}>{c}</option>)}
  </select></label>;
}

function Plan({record}) {
  const payments = installments(record);
  if (!payments.length) return null;
  const first = payments[0], last = payments.at(-1);
  return <details className="expense-plan">
    <summary>{payments.length} taksit · {price(first.cents)}
      {last.cents !== first.cents && ' / ' + price(last.cents)} · İlk ödeme {fmtDate(first.date)}</summary>
    <ol>{payments.map(p=><li key={p.date}>{fmtDate(p.date)} <strong>{price(p.cents)}</strong></li>)}</ol>
  </details>;
}

function Editor({modal, saving, onSave, onClose}) {
  const [error, setError] = useState('');
  const [date,setDate] = useState(modal.date || localToday());
  const [amount,setAmount] = useState(modal.cents == null ? '' : String(modal.cents/100).replace('.',','));
  const [split,setSplit] = useState(modal.parts > 1);
  const [count,setCount] = useState(modal.parts > 1 ? String(modal.parts) : '3');
  const [due,setDue] = useState(modal.firstDue || '');
  const parts = split ? Number(count) : 1;
  const firstDue = split ? due || date : null;
  const cents = parseCents(amount);
  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (split && !(cents >= parts)) return setError('Her taksit en az 1 kuruş olacak şekilde toplam tutarı gir.');
    if (split && firstDue < date) return setError('İlk taksit işlem tarihinden önce olamaz.');
    const note = fields.get('note').trim();
    if (Number.isNaN(cents)) return setError('Geçerli bir tutar gir. Örnek 2.450,50');
    if (cents === null && !note) return setError('Tutar veya not gir.');
    const km = fields.get('km');
    setError('');
    try {
      await onSave({kind:'expense', category:fields.get('category'), date:fields.get('date'),
        cents, parts, firstDue, note, odometer:km ? Number(km) : null});
    } catch {
      setError('Kayıt kaydedilemedi. Bağlantını kontrol edip tekrar dene.');
    }
  }
  return <div className="modal-overlay">
    <form className="modal" role="dialog" aria-modal="true" aria-labelledby="expense-title" onSubmit={submit}>
      <div className="modal-title">
        <h2 id="expense-title">{modal.id ? 'Kaydı düzenle' : 'Gider veya not ekle'}</h2>
        <button type="button" className="icon-btn" aria-label="Kapat" disabled={saving} onClick={onClose}><X/></button>
      </div>
      <div className="form-grid">
        <DateField label="Tarih" name="date" required value={date} onChange={e=>setDate(e.target.value)}/>
        <Category name="category" defaultValue={modal.category}/>
        <label>Toplam tutar (TL)<input name="amount" inputMode="decimal" placeholder="Örn. 2.450,50"
          value={amount} onChange={e=>setAmount(e.target.value)}/></label>
        <label>Kilometre (isteğe bağlı)<input type="number" min="0" max="9999999" inputMode="numeric"
          name="km" defaultValue={modal.odometer ?? ''} placeholder="Örn. 26000"/></label>
      </div>
      <label className="checkbox-line"><input type="checkbox" checked={split}
        onChange={e=>setSplit(e.target.checked)}/>Taksitli ödeme</label>
      {split && <>
        <div className="form-grid">
          <label>Taksit sayısı<input name="parts" type="number" inputMode="numeric" min="2" max="120"
            required value={count} onChange={e=>setCount(e.target.value)}/></label>
          <DateField label="İlk taksit tarihi" name="firstDue" required min={date} value={firstDue}
            onChange={e=>setDue(e.target.value)}/>
        </div>
        <Plan record={{parts, firstDue, cents}}/>
      </>}
      <label>Not<textarea name="note" rows="4" maxLength={2000} defaultValue={modal.note}
        placeholder="Örn. Akü değişti, 2 yıl garantili. Sadece not için tutarı boş bırak."/></label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="btn secondary" disabled={saving} onClick={onClose}>Vazgeç</button>
        <button className="btn primary" disabled={saving}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</button>
      </div>
    </form>
  </div>;
}

function Breakdown({title, items, monthly}) {
  const max = items.reduce((high, [,value]) => Math.max(high, value), 1);
  return <section className="panel">
    <h3>{title}</h3>
    {items.map(([key, amount]) => <div key={key} className="expense-bar">
      <span>{monthly ? new Date(key+'-01T12:00:00').toLocaleDateString('tr-TR',{month:'long',year:'numeric'}) : key}</span>
      <strong>{price(amount)}</strong>
      <div><i style={{width:100*amount/max+'%'}}/></div>
    </div>)}
  </section>;
}

export default function Expenses({rows, carName, onEdit, onDelete, ...editor}) {
  const [filters, setFilters] = useState(emptyFilters);
  const field = name => ({value:filters[name], onChange:e=>setFilters({...filters,[name]:e.target.value})});
  const {records, groups, months, dues, total, count} = report(rows, filters);
  const invalid = filters.end && filters.start > filters.end;
  return <div className="expenses">
    <div className="page-intro">
      <div><span className="eyebrow">ARAÇ TAKİBİ</span><h1>Araç <span>giderleri.</span></h1>
        <p>{carName} · Yakıt dışındaki harcamalar ve notlar</p></div>
      <button className="btn primary print-hide" onClick={()=>onEdit({kind:'expense'})}><Plus size={18}/>Gider veya not ekle</button>
    </div>
    <div className="panel filter-panel">
      <DateField label="Başlangıç" {...field('start')}/>
      <DateField label="Bitiş" {...field('end')}/>
      <Category all {...field('category')}/>
      <label>Notlarda ara<input type="search" placeholder="Örn. garanti" {...field('search')}/></label>
      <button className="btn secondary" onClick={()=>setFilters(emptyFilters)}>Sıfırla</button>
    </div>
    {invalid ? <p role="alert" className="error">Bitiş tarihi başlangıçtan önce olamaz.</p> : <>
      <p className="expense-print">{[filters.start && "Başlangıç " + fmtDate(filters.start), filters.end && "Bitiş " + fmtDate(filters.end),
        filters.category, filters.search].filter(Boolean).join(' · ') || 'Tüm kayıtlar'}</p>
      <section className="panel expense-summary">
        <div><span className="eyebrow">TOPLAM GİDER</span><h2>{price(total)}</h2>
          <small>{records.length} kayıt · {count} gider{count > 0 && ' · İşlem başına ' + price(total/count)}</small></div>
        {records.length > 0 && <div className="expense-actions print-hide">
          <button className="btn secondary" onClick={()=>download(records)}><Download size={16}/>CSV</button>
          <button className="btn secondary" onClick={()=>window.print()}><Printer size={16}/>PDF / Yazdır</button>
        </div>}
      </section>
      {count > 0 && <div className="expense-grid">
        <Breakdown title="Kategoriye göre gider" items={groups}/>
        <Breakdown title="İşlem tarihine göre aylık gider" items={months} monthly/>
      </div>}
      {dues.length > 0 && <div className="expense-dues">
        <Breakdown title="Aylık taksit planı" items={dues} monthly/>
        <small>Seçilen işlemlerin tüm vadeleri gösterilir. Taksitler toplam gidere tekrar eklenmez.</small>
      </div>}
      <section className="panel expense-history">
        <h3>İşlem geçmişi</h3>
        {!records.length && <p>{rows.length ? 'Filtrelere uygun kayıt yok.' : 'İlk giderini veya notunu ekleyerek başla.'}</p>}
        {records.map(r=><article key={r.id}>
          <div><strong>{r.category}</strong><small>{fmtDate(r.date)}{r.odometer != null && ' · '+num(r.odometer)+' km'}</small></div>
          <strong>{r.cents == null ? '—' : price(r.cents)}</strong>
          <div className="expense-actions print-hide">
            <button className="icon-btn" aria-label="Düzenle" onClick={()=>onEdit(r)}><Pencil size={17}/></button>
            <button className="icon-btn" aria-label="Sil" onClick={()=>onDelete(r)}><Trash2 size={17}/></button>
          </div>
          <Plan record={r}/>
          {r.note && <p>{r.note}</p>}
        </article>)}
      </section>
    </>}
    {editor.modal && <Editor {...editor}/>}
  </div>;
}
