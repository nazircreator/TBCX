using Microsoft.AspNetCore.Mvc;
using tbc.Services;

namespace tbc.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ContainersController : ControllerBase
    {
        private readonly IContainerService _svc;
        public ContainersController(IContainerService svc) => _svc = svc;

        [HttpGet]
        public async Task<IActionResult> Get() =>
            Ok(await _svc.GetContainersAsync());
    }
}
