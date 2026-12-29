package com.pm.apigateway.filter;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilter;
import org.springframework.cloud.gateway.filter.factory.AbstractGatewayFilterFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import com.pm.apigateway.config.RoleAccessPolicy;
import com.pm.apigateway.config.AuthenticatedIdentity;
import org.springframework.web.reactive.function.client.WebClient;


@Component
public class JwtValidationGatewayFilterFactory extends AbstractGatewayFilterFactory<Object> {

    private final WebClient webClient;
    private final RoleAccessPolicy roleAccessPolicy;

    public JwtValidationGatewayFilterFactory(WebClient.Builder webClientBuilder,
                                             @Value("${auth.service.url}") String authServiceUrl,
                                             RoleAccessPolicy roleAccessPolicy) {

        this.webClient = webClientBuilder.baseUrl(authServiceUrl).build();
        this.roleAccessPolicy = roleAccessPolicy;
    }

    @Override
    public GatewayFilter apply(Object config) {
        return (exchange, chain)->{
            String token = exchange.getRequest().getHeaders().getFirst(HttpHeaders.AUTHORIZATION);

            if(token == null || !token.startsWith("Bearer ")){
                exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                return exchange.getResponse().setComplete();
            }

            return webClient.get()
                    .uri("/identity")
                    .header(HttpHeaders.AUTHORIZATION,token)
                    .retrieve()
                    .bodyToMono(AuthenticatedIdentity.class)
                    .flatMap(identity -> {
                        if (!roleAccessPolicy.isAllowed(exchange.getRequest().getPath().value(),
                                exchange.getRequest().getMethod(), identity.role())) {
                            exchange.getResponse().setStatusCode(HttpStatus.FORBIDDEN);
                            return exchange.getResponse().setComplete();
                        }
                        var request = exchange.getRequest().mutate().headers(headers -> {
                            headers.remove("X-Authenticated-User-Id");
                            headers.remove("X-Authenticated-User-Role");
                            headers.set("X-Authenticated-User-Id", identity.userId().toString());
                            headers.set("X-Authenticated-User-Role", identity.role());
                        }).build();
                        return chain.filter(exchange.mutate().request(request).build());
                    })
                    .onErrorResume(error -> {
                        exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                        return exchange.getResponse().setComplete();
                    });
        };
    }

}
