import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page()
        await pg.goto('file://' + __import__('os').path.abspath('') + '/two_lists.html'); await pg.wait_for_timeout(300)
        await pg.pdf(path='Filter_Monitor_Parts_Lists.pdf', format='Letter', landscape=True, print_background=True, prefer_css_page_size=True,
                     display_header_footer=True, header_template='<span></span>', footer_template='<div style="font-size:7pt;color:#888;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>', margin={'top':'0.45in','bottom':'0.5in','left':'0.5in','right':'0.5in'})
        await b.close()
asyncio.run(main())
