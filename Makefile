.PHONY: dev prod down logs

dev:
	docker compose --profile dev up --build --watch

prod:
	docker compose --profile prod up --build -d

down:
	docker compose down

logs:
	docker compose logs -f
