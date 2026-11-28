import asyncio, os
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page()
        await pg.goto('file://' + os.path.abspath('parts_plain.html')); await pg.wait_for_timeout(300)
        await pg.pdf(path='Filter_Monitor_Parts_Lists.pdf', format='Letter', print_background=True, prefer_css_page_size=True, display_header_footer=True,
            header_template='<span></span>', footer_template='<div style="font-size:8pt;color:#999;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
            margin={'top':'0.7in','bottom':'0.7in','left':'0.75in','right':'0.75in'})
        await b.close()
asyncio.run(main())
