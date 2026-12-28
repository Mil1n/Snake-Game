"""Optional Playwright smoke: run local Node or static server first, set NEON_URL."""
from playwright.sync_api import sync_playwright,expect
import os,json,shutil
from pathlib import Path
route=json.loads(Path(__file__).with_name('first-roguelike-route.json').read_text())
URL=os.getenv('NEON_URL','http://127.0.0.1:8082/')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 for size in (1366,390,320):
  ctx=b.new_context(viewport={'width':size,'height':920},accept_downloads=True);p=ctx.new_page();p.set_default_timeout(6000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(URL);expect(p.locator('#adventure-link')).to_be_visible();p.wait_for_function('navigator.serviceWorker.controller!==null')
  old=p.evaluate("localStorage.getItem('neon2')")
  p.locator('#adventure-link').click();expect(p.locator('#adventure-board')).to_be_visible()
  p.wait_for_function('navigator.serviceWorker.controller!==null')
  def layout():
   assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),(size,p.evaluate('document.documentElement.scrollWidth'))
  layout()
  p.locator('[data-mode=roguelike]').click();p.locator('#seed-input').fill('123');p.locator('#seed-input').dispatch_event('change');p.clock.install()
  p.locator('#start-run').click()
  for a in route:
   p.keyboard.press(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'][a['dir']]);p.clock.run_for(a['delay'])
  expect(p.locator('#phase-pill')).to_have_text('ВЫБОР');expect(p.locator('.upgrade-choice')).to_have_count(3)
  p.locator('.upgrade-choice').first.click();expect(p.locator('#run-stage')).to_have_text('02/30');expect(p.locator('.upgrade-item')).to_have_count(1)
  p.locator('#pause-run').click();expect(p.locator('#phase-pill')).to_have_text('ПАУЗА');p.clock.run_for(1000);expect(p.locator('#phase-pill')).to_have_text('ПАУЗА')
  p.on('dialog',lambda d:d.accept());p.locator('#end-run').click();expect(p.locator('#phase-pill')).to_have_text('ФИНИШ')
  assert p.evaluate("localStorage.getItem('neon2')")==old
  p.locator('[data-neon-tab=replays]').click();expect(p.locator('.replay-meta')).to_contain_text('счёт');expect(p.get_by_role('button',name='Повторить seed')).to_be_enabled()
  with p.expect_download() as di:p.get_by_role('button',name='Скачать JSON').click()
  d=json.loads(Path(di.value.path()).read_text());assert len(d['frames'])>=2 and str(d['seed'])=='123'
  p.get_by_role('button',name='Повторить seed').click();expect(p.locator('#seed-input')).to_have_value('123');expect(p.locator('#ghost-status')).to_contain_text('Призрак')
  p.locator('[data-mode=daily]').click();assert p.locator('#seed-input').is_disabled();seed=p.locator('#seed-input').input_value();assert seed.isdigit()
  p.locator('[data-neon-tab=puzzle]').click();expect(p.locator('.np-root')).to_be_visible();expect(p.locator('.np-status[data-status]')).to_be_visible();layout()
  expect(p.get_by_role('button',name='Ежедневный UTC')).to_be_enabled();p.get_by_role('button',name='Ежедневный UTC').click();expect(p.locator('.np-status[data-status]')).to_contain_text('Ежедневный')
  layout()
  ctx.set_offline(True);p.goto(URL+'adventure.html');p.reload();expect(p.locator('#adventure-board')).to_be_visible();p.locator('[data-neon-tab=replays]').click();expect(p.get_by_role('button',name='Повторить seed')).to_be_enabled()
  p.locator('[data-neon-tab=puzzle]').click();expect(p.locator('.np-grid').first).to_be_visible();layout()
  assert not errors,errors
  ctx.close();print('PASS',size,'actual roguelike, replay, daily, puzzle, classic profile unchanged, offline',flush=True)
 b.close()
