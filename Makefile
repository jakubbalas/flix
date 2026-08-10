CONTAINER_ENGINE ?= $(shell if command -v docker >/dev/null 2>&1; then echo docker; elif command -v podman >/dev/null 2>&1; then echo podman; fi)
COMPOSE ?= $(if $(strip $(CONTAINER_ENGINE)),$(CONTAINER_ENGINE) compose)

ifeq ($(strip $(COMPOSE)),)
$(error Neither Docker nor Podman was found. Install one or set COMPOSE to a compatible Compose command)
endif

.PHONY: dev prod down logs

dev:
	$(COMPOSE) --profile dev up --build --watch

prod:
	$(COMPOSE) --profile prod up --build -d

down:
	$(COMPOSE) down

logs:
	$(COMPOSE) logs -f
