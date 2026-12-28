import {useId, useRef, useState} from 'react'

type Option={value:string,label:string,disabled?:boolean}
type Props={label:string,options:Option[],value:string,disabled:boolean,onChange:(value:string)=>void}

export function Choice({label,options,value,disabled,onChange}:Props) {
  const trigger=useRef<HTMLButtonElement>(null)
  const list=useRef<HTMLDivElement>(null)
  const wasOpen=useRef(false)
  const id=useId()
  const [open,setOpen]=useState(false)
  function close() {
    list.current!.hidePopover()
    trigger.current!.focus()
  }
  function show() {
    const menu=list.current!
    if(menu.matches(':popover-open')) return close()
    const box=trigger.current!.getBoundingClientRect()
    const below=innerHeight-box.bottom
    const above=below<200 && box.top>below
    menu.style.maxHeight=Math.max(48,Math.min(300,(above?box.top:below)-14))+'px'
    menu.style.width=Math.min(innerWidth-16,Math.max(220,box.width))+'px'
    menu.showPopover()
    menu.style.left=Math.max(8,Math.min(box.left,innerWidth-menu.offsetWidth-8))+'px'
    menu.style.top=(above?box.top-menu.offsetHeight-5:box.bottom+5)+'px'
    const active=menu.querySelector<HTMLElement>('[aria-selected=true]')
    if(active) {
      active.focus({preventScroll:true})
      menu.scrollTop=active.offsetTop-(menu.clientHeight-active.offsetHeight)/2
    }
  }
  return <>
    <button type="button" ref={trigger} className="choice" aria-label={label} aria-haspopup="listbox"
      aria-controls={id} aria-expanded={open} disabled={disabled}
      // Light dismissal can close the menu between pointerdown and click.
      onPointerDown={()=>{wasOpen.current=list.current!.matches(':popover-open')}}
      onClick={e=>{if(e.detail && wasOpen.current) close(); else show()}}
      onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();show()}}}>
      <span>{options.find(item=>item.value===value)?.label}</span>
    </button>
    <div popover="auto" id={id} role="listbox" aria-label={label} ref={list} className="choice-list"
      onToggle={e=>setOpen(e.currentTarget.matches(':popover-open'))}
      onKeyDown={e=>{
        if(e.key==='Tab'){close();return}
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
        const buttons=[...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')]
        const index=buttons.indexOf(document.activeElement as HTMLButtonElement)
        const to=({ArrowUp:index-1,ArrowDown:index+1,Home:0,End:buttons.length-1} as Record<string,number>)[e.key]
        if(typeof to==='number'){e.preventDefault();buttons[to]?.focus()}
      }}>
      {options.map(item=><button key={item.value} role="option" type="button" disabled={item.disabled}
        tabIndex={-1} aria-selected={item.value===value} onClick={()=>{close();onChange(item.value)}}>
        {item.label}
      </button>)}
    </div>
  </>
}
