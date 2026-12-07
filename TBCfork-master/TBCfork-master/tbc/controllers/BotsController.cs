using Microsoft.AspNetCore.Mvc;
using System.Threading.Tasks;
using tbc.Models.DTO;
using tbc.Models.Requests;
using tbc.Services;

namespace tbc.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class BotsController : ControllerBase
    {
        private readonly IBotService _botService;

        public BotsController(IBotService botService)
            => _botService = botService;

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateBotRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.Name))
                return BadRequest(new { error = "Name is required" });
            if (string.IsNullOrWhiteSpace(req.TelegramToken))
                return BadRequest(new { error = "TelegramToken is required" });
            if (!string.IsNullOrWhiteSpace(req.AdminId) && !long.TryParse(req.AdminId.Trim(), out _))
                return BadRequest(new { error = "AdminId must be a numeric chat id (e.g. 1202503239)" });
            if (req.Schema.ValueKind is System.Text.Json.JsonValueKind.Undefined
                or System.Text.Json.JsonValueKind.Null)
                return BadRequest(new { error = "Schema is required" });

            try
            {
                var dto = await _botService.CreateAsync(req);
                return CreatedAtAction(nameof(Get), new { id = dto.Id }, dto);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }

        [HttpGet("{id:int}")]
        public async Task<IActionResult> Get(int id)
        {
            var dto = await _botService.GetByIdAsync(id);
            return dto is null ? NotFound() : Ok(dto);
        }

        [HttpGet]
        public async Task<IActionResult> List()
        {
            var list = await _botService.ListAsync();
            return Ok(list);
        }

        [HttpPut("{id:int}")]
        public async Task<IActionResult> Update(int id, [FromBody] UpdateBotRequest req)
        {
            var dto = await _botService.UpdateAsync(id, req);
            return dto is null
                ? NotFound()
                : Ok(dto);
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            var deleted = await _botService.DeleteAsync(id);
            return deleted
                ? NoContent()
                : NotFound(new { error = $"Bot with id={id} not found" });
        }

        [HttpPost("{id:int}/start")]
        public async Task<IActionResult> Start(int id)
        {
            var started = await _botService.StartAsync(id);
            return started
                ? NoContent()
                : NotFound(new { error = $"Bot with id={id} not found or failed to start" });
        }

        [HttpPost("{id:int}/stop")]
        public async Task<IActionResult> Stop(int id)
        {
            var stopped = await _botService.StopAsync(id);
            return stopped
                ? NoContent()
                : NotFound(new { error = $"Bot with id={id} not found or failed to stop" });
        }

        [HttpPost("{id:int}/rebuild")]
        public async Task<IActionResult> Rebuild(int id, [FromBody] UpdateBotRequest req)
        {
            if (!string.IsNullOrWhiteSpace(req.AdminId) && !long.TryParse(req.AdminId.Trim(), out _))
                return BadRequest(new { error = "AdminId must be a numeric chat id (e.g. 1202503239)" });

            try
            {
                var dto = await _botService.RebuildAsync(id, req);
                return dto is null
                    ? NotFound(new { error = $"Bot with id={id} not found or failed to rebuild" })
                    : Ok(dto);
            }
            catch (Exception ex) when (ex is not ArgumentException)
            {
                return StatusCode(500, new { error = "Сборка контейнера не удалась: " + ex.Message });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }
    }
}
