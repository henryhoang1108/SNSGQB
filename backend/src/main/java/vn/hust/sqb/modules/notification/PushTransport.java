package vn.hust.sqb.modules.notification;

public interface PushTransport {

    boolean available();

    Delivery send(String token, PushMessage message);

    enum Delivery {
        SENT,
        INVALID_TOKEN,
        FAILED
    }
}
