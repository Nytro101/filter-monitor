import asyncio, os, sys
from playwright.async_api import async_playwright
src, out = sys.argv[1], sys.argv[2]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page()
        await pg.goto('file://' + os.path.abspath(src)); await pg.wait_for_timeout(300)
        await pg.pdf(path=out, format='Letter', print_background=True, prefer_css_page_size=True, display_header_footer=True,
            header_template='<span></span>', footer_template='<div style="font-size:8pt;color:#999;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
            margin={'top':'0.6in','bottom':'0.65in','left':'0.65in','right':'0.65in'})
        await b.close()
asyncio.run(main())
